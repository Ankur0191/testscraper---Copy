# RAG Phase 1 — database foundation

## Status

- Migration staged: `backend/migrations/005_rag_foundation.sql`
- Target project: `TICRivalmap` (`aryztdrywvkbqyjvjqqz`)
- Deployment status: **not applied** to any hosted database.
- Production status: unchanged.

## Why no hosted Supabase preview branch was created

The Supabase organization containing TICRivalmap is currently on the Free plan. Supabase's current deployment documentation says hosted preview branching requires the Pro plan. Branch compute is usage-billed and starts at approximately USD 0.01344/hour for the default Micro branch size. This change is therefore staged in a Git branch and must be validated against a local Supabase stack or a separately approved development environment before production rollout.

## What the migration adds

The migration is additive and does not update, delete, or duplicate existing intelligence records.

- `ai.rag_documents`: one canonical projection per source record.
- `ai.document_pillars`: mappings to the canonical 12 TIC pillars.
- `ai.rag_chunks`: text chunks, tsvector, and 1,536-dimensional embeddings.
- `ai.embedding_jobs`: idempotent incremental indexing queue.
- `ai.conversations`, `ai.messages`, `ai.message_citations`: persistent chat history and source provenance.
- `public.rag_hybrid_search`: keyword + vector retrieval with tenant, pillar and competitor filters. It is executable by `service_role` only.

Existing public intelligence tables remain authoritative. The migration does not backfill documents, generate embeddings, or call OpenAI.

## Security design

- The `ai` schema is private and is not intended to be added to the Supabase Data API exposed-schema list.
- `anon` and `authenticated` receive no schema/table grants.
- RLS is enabled on every new table.
- Conversation policies are user- and organization-scoped.
- The FastAPI service must validate the incoming Supabase access token with Supabase Auth, resolve membership from `public.organization_members`, and derive the organization ID server-side.
- Any service-role query must include the resolved organization ID. Service-role credentials bypass RLS and must never reach the browser.
- Citation snapshots preserve source metadata even if a source document is later refreshed.

## Validation

Static contract tests:

```bash
cd backend
python -m pytest tests/test_rag_migration_contract.py -q
```

Database validation is still required against a disposable PostgreSQL/Supabase environment before the migration is applied to TICRivalmap.

## Next step after approval

Run the migration in a local Supabase environment, then verify:

1. vector extension is installed in the `extensions` schema;
2. all seven AI tables exist and have RLS enabled;
3. the private `ai` schema is not Data API-exposed;
4. the retrieval function is executable only by `service_role`;
5. a user from one organization cannot search or read conversations from another;
6. source/chunk deletion preserves citation snapshots and only nulls `message_citations.document_id` / `chunk_id`, never the organization ID.
