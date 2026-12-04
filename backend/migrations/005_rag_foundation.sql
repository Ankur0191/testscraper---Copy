-- =============================================================================
-- RivalMap AI / RAG foundation
-- Migration: 005_rag_foundation.sql
--
-- Target: TICRivalmap
-- Scope: additive only. No existing intelligence rows or source tables are changed.
-- Apply first to a local Supabase stack or an isolated development database.
-- Do NOT apply to production until the migration and tenant-isolation tests pass.
--
-- Architecture:
--   * Existing public intelligence tables remain the canonical source of truth.
--   * ai.rag_documents / ai.rag_chunks provide an indexed retrieval projection.
--   * ai.document_pillars maps documents to the canonical 12 TIC pillars.
--   * ai.embedding_jobs supports idempotent incremental indexing.
--   * ai.conversations / messages / citations persist chat history and provenance.
--   * public.rag_hybrid_search is callable only by service_role.
-- =============================================================================

BEGIN;

-- pgvector is installed into Supabase's extensions schema.
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS ai;
COMMENT ON SCHEMA ai IS
  'Private RivalMap AI schema. Not intended to be exposed through the Supabase Data API.';

-- Keep the schema private to the trusted backend. The FastAPI service validates
-- the Supabase JWT and organization membership before using the service-role key.
REVOKE ALL ON SCHEMA ai FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA ai TO service_role;
GRANT USAGE ON SCHEMA extensions TO service_role;

-- ---------------------------------------------------------------------------
-- A composite unique index allows RAG documents to enforce that their
-- optional competitor belongs to the same tenant as the document.
CREATE UNIQUE INDEX IF NOT EXISTS competitors_org_id_id_rag_uq
  ON public.competitors (organization_id, id);

-- Document registry: one canonical indexed document per source record.
-- source_record_id is text intentionally: most sources use UUIDs, but some
-- historical source identifiers are slugs or external IDs.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai.rag_documents (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id         uuid,
  source_schema         text NOT NULL DEFAULT 'public',
  source_table          text NOT NULL,
  source_record_id      text NOT NULL,
  document_type         text NOT NULL DEFAULT 'intelligence',
  title                 text NOT NULL,
  content               text NOT NULL,
  source_name           text,
  source_type           text,
  canonical_url         text,
  source_published_at   timestamptz,
  source_date_status    text NOT NULL DEFAULT 'unknown'
    CHECK (source_date_status IN ('verified', 'estimated', 'unknown', 'quarantined')),
  source_reliability    numeric(5,4)
    CHECK (source_reliability IS NULL OR source_reliability BETWEEN 0 AND 1),
  confidence            numeric(5,4)
    CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  importance            numeric(10,4),
  content_hash          text NOT NULL,
  metadata              jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  is_active             boolean NOT NULL DEFAULT true,
  indexed_at            timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT rag_documents_source_identity_uq
    UNIQUE (organization_id, source_schema, source_table, source_record_id),
  CONSTRAINT rag_documents_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT rag_documents_competitor_tenant_fk
    FOREIGN KEY (organization_id, competitor_id)
    REFERENCES public.competitors (organization_id, id)
    ON DELETE SET NULL (competitor_id)
);

CREATE INDEX IF NOT EXISTS rag_documents_org_competitor_idx
  ON ai.rag_documents (organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS rag_documents_org_published_idx
  ON ai.rag_documents (organization_id, source_published_at DESC);

CREATE INDEX IF NOT EXISTS rag_documents_org_table_idx
  ON ai.rag_documents (organization_id, source_table, updated_at DESC);

CREATE INDEX IF NOT EXISTS rag_documents_content_hash_idx
  ON ai.rag_documents (organization_id, content_hash);

-- ---------------------------------------------------------------------------
-- Canonical TIC pillar mapping. A document may belong to multiple pillars.
-- Keep this list aligned with frontend/src/lib/intelligence/ticPillars.ts.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai.document_pillars (
  organization_id  uuid NOT NULL,
  document_id      uuid NOT NULL,
  pillar_slug      text NOT NULL
    CHECK (pillar_slug IN (
      'business-description',
      'financial-intelligence',
      'ma-intelligence',
      'business-insights',
      'governance-intelligence',
      'commercial-intelligence',
      'digital-social-intelligence',
      'business-clients-intelligence',
      'threat-predictive-ai',
      'corporate-intelligence',
      'technology-intelligence',
      'market-competitive'
    )),
  assigned_by      text NOT NULL DEFAULT 'system'
    CHECK (assigned_by IN ('system', 'rule', 'analyst')),
  confidence       numeric(5,4)
    CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  created_at       timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (organization_id, document_id, pillar_slug),
  CONSTRAINT document_pillars_document_tenant_fk
    FOREIGN KEY (organization_id, document_id)
    REFERENCES ai.rag_documents (organization_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS document_pillars_org_pillar_idx
  ON ai.document_pillars (organization_id, pillar_slug, document_id);

-- ---------------------------------------------------------------------------
-- Chunks and embeddings. 1536 dimensions match text-embedding-3-small.
-- We retain text content and source linkage even before embeddings are generated.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai.rag_chunks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL,
  document_id       uuid NOT NULL,
  chunk_index       integer NOT NULL CHECK (chunk_index >= 0),
  content           text NOT NULL,
  content_hash      text NOT NULL,
  embedding         extensions.vector(1536),
  embedding_model   text NOT NULL DEFAULT 'text-embedding-3-small',
  embedding_created_at timestamptz,
  search_vector     tsvector GENERATED ALWAYS AS (
    to_tsvector('simple'::regconfig, coalesce(content, ''))
  ) STORED,
  metadata          jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT rag_chunks_document_index_uq UNIQUE (document_id, chunk_index),
  CONSTRAINT rag_chunks_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT rag_chunks_document_tenant_fk
    FOREIGN KEY (organization_id, document_id)
    REFERENCES ai.rag_documents (organization_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS rag_chunks_org_document_idx
  ON ai.rag_chunks (organization_id, document_id);

CREATE INDEX IF NOT EXISTS rag_chunks_search_vector_idx
  ON ai.rag_chunks USING gin (search_vector);

CREATE INDEX IF NOT EXISTS rag_chunks_embedding_hnsw_idx
  ON ai.rag_chunks USING hnsw (embedding extensions.vector_cosine_ops)
  WITH (m = 16, ef_construction = 64)
  WHERE embedding IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Incremental indexing queue. Jobs are scoped by organization and document.
-- The partial unique index prevents duplicate active jobs for an unchanged
-- source document while retaining completed/failed execution history.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai.embedding_jobs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL,
  document_id       uuid NOT NULL,
  job_type          text NOT NULL DEFAULT 'index_document'
    CHECK (job_type IN ('index_document', 'rechunk_document', 'delete_document')),
  content_hash      text NOT NULL,
  status            text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'retrying', 'completed', 'failed')),
  attempt_count     integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts      integer NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 20),
  run_after         timestamptz NOT NULL DEFAULT now(),
  locked_at         timestamptz,
  locked_by         text,
  last_error        text,
  payload           jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(payload) = 'object'),
  started_at        timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT embedding_jobs_document_tenant_fk
    FOREIGN KEY (organization_id, document_id)
    REFERENCES ai.rag_documents (organization_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS embedding_jobs_due_idx
  ON ai.embedding_jobs (run_after, created_at)
  WHERE status IN ('pending', 'retrying');

CREATE INDEX IF NOT EXISTS embedding_jobs_org_status_idx
  ON ai.embedding_jobs (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS embedding_jobs_org_document_idx
  ON ai.embedding_jobs (organization_id, document_id);

CREATE UNIQUE INDEX IF NOT EXISTS embedding_jobs_active_identity_uq
  ON ai.embedding_jobs (organization_id, document_id, job_type, content_hash)
  WHERE status IN ('pending', 'processing', 'retrying');

-- ---------------------------------------------------------------------------
-- Persistent, user-owned conversations.
-- History is tenant-scoped AND user-scoped: members do not automatically see
-- each other's private AI conversations.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai.conversations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title             text NOT NULL DEFAULT 'New conversation',
  status            text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived')),
  context           jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(context) = 'object'),
  last_message_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT conversations_org_id_uq UNIQUE (organization_id, id)
);

CREATE INDEX IF NOT EXISTS conversations_user_recent_idx
  ON ai.conversations (organization_id, user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai.messages (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL,
  conversation_id   uuid NOT NULL,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role              text NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content           text NOT NULL,
  answer_mode       text
    CHECK (answer_mode IS NULL OR answer_mode IN ('evidence', 'general', 'mixed')),
  model             text,
  prompt_tokens     integer CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
  completion_tokens integer CHECK (completion_tokens IS NULL OR completion_tokens >= 0),
  retrieval_metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(retrieval_metadata) = 'object'),
  created_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT messages_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT messages_conversation_tenant_fk
    FOREIGN KEY (organization_id, conversation_id)
    REFERENCES ai.conversations (organization_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS messages_conversation_time_idx
  ON ai.messages (organization_id, conversation_id, created_at);

CREATE INDEX IF NOT EXISTS messages_user_idx
  ON ai.messages (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai.message_citations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL,
  message_id        uuid NOT NULL,
  document_id       uuid,
  chunk_id          uuid,
  citation_index    integer NOT NULL CHECK (citation_index > 0),
  quote             text,
  source_snapshot   jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(source_snapshot) = 'object'),
  retrieval_score   double precision,
  created_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT message_citations_message_tenant_fk
    FOREIGN KEY (organization_id, message_id)
    REFERENCES ai.messages (organization_id, id)
    ON DELETE CASCADE,
  CONSTRAINT message_citations_document_tenant_fk
    FOREIGN KEY (organization_id, document_id)
    REFERENCES ai.rag_documents (organization_id, id)
    ON DELETE SET NULL (document_id),
  CONSTRAINT message_citations_chunk_tenant_fk
    FOREIGN KEY (organization_id, chunk_id)
    REFERENCES ai.rag_chunks (organization_id, id)
    ON DELETE SET NULL (chunk_id),
  CONSTRAINT message_citations_index_uq
    UNIQUE (organization_id, message_id, citation_index)
);

CREATE INDEX IF NOT EXISTS message_citations_message_idx
  ON ai.message_citations (organization_id, message_id, citation_index);

CREATE INDEX IF NOT EXISTS message_citations_document_idx
  ON ai.message_citations (organization_id, document_id);

CREATE INDEX IF NOT EXISTS message_citations_chunk_idx
  ON ai.message_citations (organization_id, chunk_id);

-- ---------------------------------------------------------------------------
-- Updated-at and conversation activity triggers.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ai.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION ai.bump_conversation_activity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, ai
AS $function$
BEGIN
  UPDATE ai.conversations
     SET last_message_at = NEW.created_at,
         updated_at = pg_catalog.now()
   WHERE id = NEW.conversation_id
     AND organization_id = NEW.organization_id;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS rag_documents_touch_updated_at ON ai.rag_documents;
CREATE TRIGGER rag_documents_touch_updated_at
BEFORE UPDATE ON ai.rag_documents
FOR EACH ROW EXECUTE FUNCTION ai.touch_updated_at();

DROP TRIGGER IF EXISTS rag_chunks_touch_updated_at ON ai.rag_chunks;
CREATE TRIGGER rag_chunks_touch_updated_at
BEFORE UPDATE ON ai.rag_chunks
FOR EACH ROW EXECUTE FUNCTION ai.touch_updated_at();

DROP TRIGGER IF EXISTS embedding_jobs_touch_updated_at ON ai.embedding_jobs;
CREATE TRIGGER embedding_jobs_touch_updated_at
BEFORE UPDATE ON ai.embedding_jobs
FOR EACH ROW EXECUTE FUNCTION ai.touch_updated_at();

DROP TRIGGER IF EXISTS conversations_touch_updated_at ON ai.conversations;
CREATE TRIGGER conversations_touch_updated_at
BEFORE UPDATE ON ai.conversations
FOR EACH ROW EXECUTE FUNCTION ai.touch_updated_at();

DROP TRIGGER IF EXISTS messages_bump_conversation_activity ON ai.messages;
CREATE TRIGGER messages_bump_conversation_activity
AFTER INSERT ON ai.messages
FOR EACH ROW EXECUTE FUNCTION ai.bump_conversation_activity();

-- ---------------------------------------------------------------------------
-- RLS. The ai schema is private and currently server-only. RLS is enabled as
-- defence in depth. Chat policies are ready for authenticated database access
-- if that access model is introduced later; no Data API grants are given here.
-- The trusted FastAPI backend uses service_role only after verifying the JWT
-- with Supabase Auth and checking organization_members for the active tenant.
-- ---------------------------------------------------------------------------
ALTER TABLE ai.rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai.document_pillars ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai.rag_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai.embedding_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai.message_citations ENABLE ROW LEVEL SECURITY;

CREATE POLICY conversations_select_own_member
  ON ai.conversations FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.organization_members AS om
      WHERE om.organization_id = conversations.organization_id
        AND om.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY conversations_insert_own_member
  ON ai.conversations FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.organization_members AS om
      WHERE om.organization_id = conversations.organization_id
        AND om.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY conversations_update_own_member
  ON ai.conversations FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.organization_members AS om
      WHERE om.organization_id = conversations.organization_id
        AND om.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.organization_members AS om
      WHERE om.organization_id = conversations.organization_id
        AND om.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY conversations_delete_own_member
  ON ai.conversations FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.organization_members AS om
      WHERE om.organization_id = conversations.organization_id
        AND om.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY messages_select_own_conversation
  ON ai.messages FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM ai.conversations AS c
      JOIN public.organization_members AS om
        ON om.organization_id = c.organization_id
       AND om.user_id = (SELECT auth.uid())
      WHERE c.id = messages.conversation_id
        AND c.organization_id = messages.organization_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY messages_insert_own_conversation
  ON ai.messages FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM ai.conversations AS c
      JOIN public.organization_members AS om
        ON om.organization_id = c.organization_id
       AND om.user_id = (SELECT auth.uid())
      WHERE c.id = messages.conversation_id
        AND c.organization_id = messages.organization_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY citations_select_own_conversation
  ON ai.message_citations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM ai.messages AS m
      JOIN ai.conversations AS c
        ON c.id = m.conversation_id
       AND c.organization_id = m.organization_id
      JOIN public.organization_members AS om
        ON om.organization_id = c.organization_id
       AND om.user_id = (SELECT auth.uid())
      WHERE m.id = message_citations.message_id
        AND m.organization_id = message_citations.organization_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

-- No policies are added for documents, chunks, pillar mappings, or jobs:
-- these remain backend-only (deny by default for anon/authenticated).

-- Explicit least-privilege grants. Never expose the private ai schema or its
-- tables to anon/authenticated clients. service_role is only used server-side.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA ai FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ai TO service_role;
REVOKE ALL ON FUNCTION ai.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ai.bump_conversation_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ai.touch_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION ai.bump_conversation_activity() TO service_role;

-- ---------------------------------------------------------------------------
-- Hybrid retrieval RPC. Keyword and vector rankings are combined with
-- Reciprocal Rank Fusion. Organization/pillar/competitor filters are mandatory
-- parameters or applied before ranking, never after sending data to the model.
-- This public wrapper is executable only by service_role; the ai schema itself
-- remains private and unexposed through the Data API.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rag_hybrid_search(
  p_organization_id uuid,
  p_query_embedding extensions.vector(1536),
  p_query_text text,
  p_pillar_slugs text[] DEFAULT NULL,
  p_competitor_ids uuid[] DEFAULT NULL,
  p_match_count integer DEFAULT 12,
  p_semantic_weight real DEFAULT 0.65,
  p_keyword_weight real DEFAULT 0.35
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  competitor_id uuid,
  title text,
  chunk_content text,
  source_table text,
  source_record_id text,
  source_name text,
  canonical_url text,
  source_published_at timestamptz,
  source_reliability numeric,
  confidence numeric,
  document_metadata jsonb,
  pillar_slugs text[],
  semantic_similarity double precision,
  keyword_score real,
  fused_score double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, extensions, ai
AS $function$
  WITH eligible AS (
    SELECT
      c.id AS chunk_id,
      c.document_id,
      c.organization_id,
      c.content,
      c.embedding,
      c.search_vector,
      c.metadata AS chunk_metadata,
      d.title,
      d.source_table,
      d.source_record_id,
      d.source_name,
      d.canonical_url,
      d.source_published_at,
      d.source_reliability,
      d.confidence,
      d.metadata AS document_metadata,
      d.competitor_id
    FROM ai.rag_chunks AS c
    JOIN ai.rag_documents AS d
      ON d.id = c.document_id
     AND d.organization_id = c.organization_id
    WHERE c.organization_id = p_organization_id
      AND d.is_active = true
      AND (
        p_competitor_ids IS NULL
        OR cardinality(p_competitor_ids) = 0
        OR d.competitor_id = ANY (p_competitor_ids)
      )
      AND (
        p_pillar_slugs IS NULL
        OR cardinality(p_pillar_slugs) = 0
        OR EXISTS (
          SELECT 1
          FROM ai.document_pillars AS dp
          WHERE dp.organization_id = d.organization_id
            AND dp.document_id = d.id
            AND dp.pillar_slug = ANY (p_pillar_slugs)
        )
      )
  ),
  semantic_ranked AS (
    SELECT
      e.chunk_id,
      row_number() OVER (
        ORDER BY e.embedding OPERATOR(extensions.<=>) p_query_embedding
      ) AS rank_position,
      (1 - (e.embedding OPERATOR(extensions.<=>) p_query_embedding))::double precision
        AS semantic_similarity
    FROM eligible AS e
    WHERE p_query_embedding IS NOT NULL
      AND e.embedding IS NOT NULL
    ORDER BY e.embedding OPERATOR(extensions.<=>) p_query_embedding
    LIMIT LEAST(GREATEST(COALESCE(p_match_count, 12), 1), 25) * 4
  ),
  keyword_ranked AS (
    SELECT
      e.chunk_id,
      row_number() OVER (
        ORDER BY pg_catalog.ts_rank_cd(
          e.search_vector,
          pg_catalog.websearch_to_tsquery('simple', p_query_text)
        ) DESC
      ) AS rank_position,
      pg_catalog.ts_rank_cd(
        e.search_vector,
        pg_catalog.websearch_to_tsquery('simple', p_query_text)
      )::real AS keyword_score
    FROM eligible AS e
    WHERE p_query_text IS NOT NULL
      AND pg_catalog.btrim(p_query_text) <> ''
      AND e.search_vector @@ pg_catalog.websearch_to_tsquery('simple', p_query_text)
    ORDER BY pg_catalog.ts_rank_cd(
      e.search_vector,
      pg_catalog.websearch_to_tsquery('simple', p_query_text)
    ) DESC
    LIMIT LEAST(GREATEST(COALESCE(p_match_count, 12), 1) * 4, 100)
  ),
  fused AS (
    SELECT
      ranked.chunk_id,
      SUM(ranked.contribution)::double precision AS fused_score
    FROM (
      SELECT
        s.chunk_id,
        GREATEST(0.0, LEAST(COALESCE(p_semantic_weight, 0.65), 1.0))::double precision
          / (60.0 + s.rank_position) AS contribution
      FROM semantic_ranked AS s
      UNION ALL
      SELECT
        k.chunk_id,
        GREATEST(0.0, LEAST(COALESCE(p_keyword_weight, 0.35), 1.0))::double precision
          / (60.0 + k.rank_position) AS contribution
      FROM keyword_ranked AS k
    ) AS ranked
    GROUP BY ranked.chunk_id
  )
  SELECT
    e.chunk_id,
    e.document_id,
    e.competitor_id,
    e.title,
    e.content AS chunk_content,
    e.source_table,
    e.source_record_id,
    e.source_name,
    e.canonical_url,
    e.source_published_at,
    e.source_reliability,
    e.confidence,
    e.document_metadata || e.chunk_metadata AS document_metadata,
    COALESCE(p.pillars, ARRAY[]::text[]) AS pillar_slugs,
    COALESCE(s.semantic_similarity, 0)::double precision AS semantic_similarity,
    COALESCE(k.keyword_score, 0)::real AS keyword_score,
    f.fused_score
  FROM fused AS f
  JOIN eligible AS e
    ON e.chunk_id = f.chunk_id
  LEFT JOIN semantic_ranked AS s
    ON s.chunk_id = f.chunk_id
  LEFT JOIN keyword_ranked AS k
    ON k.chunk_id = f.chunk_id
  LEFT JOIN LATERAL (
    SELECT array_agg(dp.pillar_slug ORDER BY dp.pillar_slug) AS pillars
    FROM ai.document_pillars AS dp
    WHERE dp.organization_id = e.organization_id
      AND dp.document_id = e.document_id
  ) AS p ON true
  ORDER BY f.fused_score DESC
  LIMIT LEAST(GREATEST(COALESCE(p_match_count, 12), 1), 100);
$function$;

REVOKE ALL ON FUNCTION public.rag_hybrid_search(
  uuid, extensions.vector, text, text[], uuid[], integer, real, real
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.rag_hybrid_search(
  uuid, extensions.vector, text, text[], uuid[], integer, real, real
) TO service_role;

COMMENT ON TABLE ai.rag_documents IS
  'Canonical, tenant-scoped index projection of RivalMap source records. Original source tables remain authoritative.';

COMMENT ON TABLE ai.rag_chunks IS
  'Text chunks and OpenAI embeddings for hybrid semantic and keyword retrieval. Embeddings use text-embedding-3-small (1536 dimensions) by default.';

COMMENT ON TABLE ai.document_pillars IS
  'Many-to-many association between indexed source documents and the canonical 12 TIC pillars.';

COMMENT ON TABLE ai.embedding_jobs IS
  'Idempotent queue for indexing, re-chunking and deleting RAG documents.';

COMMENT ON TABLE ai.conversations IS
  'Private, persistent RivalMap AI conversations scoped to an organization and owning user.';

COMMENT ON TABLE ai.messages IS
  'Persistent user and assistant turns, including response mode and retrieval metadata.';

COMMENT ON TABLE ai.message_citations IS
  'Evidence citations attached to assistant messages, with a source snapshot for reproducibility.';

COMMIT;
