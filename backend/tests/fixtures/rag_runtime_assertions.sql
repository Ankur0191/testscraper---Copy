-- Runtime integration assertions for the RAG foundation migration.
-- Runs only in a disposable CI PostgreSQL instance.
DO $checks$
DECLARE
  v_rls_count integer;
  v_result_ids text[];
  v_doc_a uuid;
  v_doc_b uuid;
  v_chunk_a uuid;
  v_conversation_a uuid;
  v_user_message uuid;
  v_answer_message uuid;
  v_embedding extensions.vector(1536);
  v_org_a uuid := '00000000-0000-0000-0000-000000000001';
  v_org_b uuid := '00000000-0000-0000-0000-000000000002';
  v_comp_a uuid := '20000000-0000-0000-0000-000000000001';
  v_comp_b uuid := '20000000-0000-0000-0000-000000000002';
  v_user_a uuid := '10000000-0000-0000-0000-000000000001';
  v_user_b uuid := '10000000-0000-0000-0000-000000000002';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'vector'
  ) THEN
    RAISE EXCEPTION 'pgvector extension was not installed';
  END IF;

  SELECT count(*) INTO v_rls_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'ai'
    AND c.relkind = 'r'
    AND c.relrowsecurity;

  IF v_rls_count <> 7 THEN
    RAISE EXCEPTION 'Expected RLS on 7 AI tables, found %', v_rls_count;
  END IF;

  IF has_schema_privilege('authenticated', 'ai', 'USAGE') THEN
    RAISE EXCEPTION 'authenticated unexpectedly has USAGE on private ai schema';
  END IF;
  IF NOT has_schema_privilege('service_role', 'ai', 'USAGE') THEN
    RAISE EXCEPTION 'service_role is missing USAGE on ai schema';
  END IF;
  IF has_function_privilege(
    'anon',
    'public.rag_hybrid_search(uuid,extensions.vector,text,text[],uuid[],integer,real,real)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'anon unexpectedly can execute rag_hybrid_search';
  END IF;
  IF NOT has_function_privilege(
    'service_role',
    'public.rag_hybrid_search(uuid,extensions.vector,text,text[],uuid[],integer,real,real)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'service_role cannot execute rag_hybrid_search';
  END IF;

  -- A source document may only reference a competitor from the same tenant.
  BEGIN
    INSERT INTO ai.rag_documents (
      organization_id, competitor_id, source_table, source_record_id,
      title, content, content_hash
    ) VALUES (
      v_org_a, v_comp_b, 'developments', 'cross-tenant-competitor',
      'Invalid reference', 'Must be rejected', 'invalid-cross-tenant'
    );
    RAISE EXCEPTION 'Cross-tenant competitor reference was unexpectedly accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$checks$;

-- Use the exact production role intended for trusted FastAPI retrieval.
SET ROLE service_role;

DO $retrieval$
DECLARE
  v_embedding extensions.vector(1536);
  v_doc_a uuid;
  v_doc_b uuid;
  v_chunk_a uuid;
  v_conversation_a uuid;
  v_user_message uuid;
  v_answer_message uuid;
  v_result_ids text[];
  v_citation_count integer;
  v_source_snapshot jsonb;
  v_org_a uuid := '00000000-0000-0000-0000-000000000001';
  v_org_b uuid := '00000000-0000-0000-0000-000000000002';
  v_comp_a uuid := '20000000-0000-0000-0000-000000000001';
  v_comp_b uuid := '20000000-0000-0000-0000-000000000002';
  v_user_a uuid := '10000000-0000-0000-0000-000000000001';
  v_user_b uuid := '10000000-0000-0000-0000-000000000002';
BEGIN
  v_embedding := (
    '[1,' || repeat('0,', 1534) || '0]'
  )::extensions.vector(1536);

  INSERT INTO ai.rag_documents (
    organization_id, competitor_id, source_table, source_record_id,
    document_type, title, content, source_name, canonical_url,
    source_published_at, source_date_status, source_reliability,
    confidence, content_hash
  ) VALUES (
    v_org_a, v_comp_a, 'developments', 'sgs-hiring-a',
    'workforce', 'SGS hiring in Asia', 'SGS hiring laboratory roles in Asia',
    'SGS Careers', 'https://example.test/sgs-jobs',
    now(), 'verified', 0.95, 0.90, 'ci-hash-a'
  ) RETURNING id INTO v_doc_a;

  INSERT INTO ai.rag_documents (
    organization_id, competitor_id, source_table, source_record_id,
    document_type, title, content, source_name, canonical_url,
    source_published_at, source_date_status, source_reliability,
    confidence, content_hash
  ) VALUES (
    v_org_b, v_comp_b, 'developments', 'other-tenant-secret',
    'workforce', 'SGS hiring in Asia', 'SGS hiring laboratory roles in Asia',
    'Private Other Tenant Source', 'https://example.test/private',
    now(), 'verified', 0.99, 0.99, 'ci-hash-b'
  ) RETURNING id INTO v_doc_b;

  INSERT INTO ai.document_pillars (organization_id, document_id, pillar_slug)
  VALUES
    (v_org_a, v_doc_a, 'market-competitive'),
    (v_org_b, v_doc_b, 'market-competitive');

  INSERT INTO ai.rag_chunks (
    organization_id, document_id, chunk_index, content, content_hash, embedding
  ) VALUES (
    v_org_a, v_doc_a, 0, 'SGS hiring laboratory roles in Asia', 'ci-chunk-a', v_embedding
  ) RETURNING id INTO v_chunk_a;

  INSERT INTO ai.rag_chunks (
    organization_id, document_id, chunk_index, content, content_hash, embedding
  ) VALUES (
    v_org_b, v_doc_b, 0, 'SGS hiring laboratory roles in Asia', 'ci-chunk-b', v_embedding
  );

  SELECT array_agg(source_record_id ORDER BY source_record_id)
  INTO v_result_ids
  FROM public.rag_hybrid_search(
    v_org_a,
    v_embedding,
    'SGS hiring laboratory Asia',
    ARRAY['market-competitive']::text[],
    NULL,
    10,
    0.65,
    0.35
  );

  IF v_result_ids IS DISTINCT FROM ARRAY['sgs-hiring-a']::text[] THEN
    RAISE EXCEPTION 'Tenant-isolated retrieval returned %, expected only sgs-hiring-a', v_result_ids;
  END IF;

  -- A message cannot reference a conversation owned by another tenant.
  INSERT INTO ai.conversations (organization_id, user_id, title)
  VALUES (v_org_a, v_user_a, 'Integration test')
  RETURNING id INTO v_conversation_a;

  INSERT INTO ai.messages (
    organization_id, conversation_id, user_id, role, content
  ) VALUES (
    v_org_a, v_conversation_a, v_user_a, 'user', 'Compare hiring activity'
  ) RETURNING id INTO v_user_message;

  BEGIN
    INSERT INTO ai.messages (
      organization_id, conversation_id, user_id, role, content
    ) VALUES (
      v_org_b, v_conversation_a, v_user_b, 'user', 'Cross-tenant attempt'
    );
    RAISE EXCEPTION 'Cross-tenant conversation reference was unexpectedly accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  INSERT INTO ai.messages (
    organization_id, conversation_id, user_id, role, content, answer_mode
  ) VALUES (
    v_org_a, v_conversation_a, v_user_a, 'assistant',
    'SGS has matching hiring evidence in the current view.', 'evidence'
  ) RETURNING id INTO v_answer_message;

  INSERT INTO ai.message_citations (
    organization_id, message_id, document_id, chunk_id, citation_index,
    quote, source_snapshot
  ) VALUES (
    v_org_a, v_answer_message, v_doc_a, v_chunk_a, 1,
    'SGS hiring laboratory roles in Asia',
    '{"source":"SGS Careers","url":"https://example.test/sgs-jobs"}'::jsonb
  );

  -- Deleting an indexed source retains the citation snapshot and tenant key.
  DELETE FROM ai.rag_documents WHERE id = v_doc_a;

  SELECT count(*)
  INTO v_citation_count
  FROM ai.message_citations
  WHERE organization_id = v_org_a
    AND message_id = v_answer_message
    AND citation_index = 1
    AND document_id IS NULL
    AND chunk_id IS NULL;

  SELECT source_snapshot
  INTO v_source_snapshot
  FROM ai.message_citations
  WHERE organization_id = v_org_a
    AND message_id = v_answer_message
    AND citation_index = 1;

  IF v_citation_count <> 1
     OR v_source_snapshot->>'source' <> 'SGS Careers' THEN
    RAISE EXCEPTION 'Citation snapshot was not preserved after source deletion';
  END IF;
END
$retrieval$;

RESET ROLE;

-- A simple final assertion that no test fixtures leaked into an unintended tenant.
DO $final$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ai.rag_documents
    WHERE organization_id = '00000000-0000-0000-0000-000000000001'
      AND competitor_id = '20000000-0000-0000-0000-000000000002'
  ) THEN
    RAISE EXCEPTION 'Cross-tenant competitor row remains';
  END IF;
END
$final$;
