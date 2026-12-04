# RivalMap Intelligence Backend — RAG Phase 2

This backend contains the existing intelligence collectors plus the first server-side runtime for RivalMap Executive Copilot.

## Existing collectors

- LinkedIn jobs and company posts
- Governance board, executives, and shareholders
- News, acquisitions, and announcements

The source-URL configuration remains separate from crawler logic under `config/companies/`.

## Setup

```bash
cd backend
python -m venv .venv
# activate the venv
pip install -r requirements.txt
playwright install chromium
```

Never commit `storage/session/linkedin_state.json` or `.env`.

## Required environment

Copy `.env.example` to `.env` and configure:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Publishable/anon key used with Supabase Auth to verify a user's Bearer access token |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend-only Supabase key used to read tenant membership and source records |
| `SUPABASE_DB_URL` | Server-only PostgreSQL connection URL to the same Supabase project |
| `OPENAI_API_KEY` | Server-only OpenAI API key |
| `OPENAI_CHAT_MODEL` | Responses API model enabled for your OpenAI project |
| `OPENAI_EMBEDDING_MODEL` | Must be `text-embedding-3-small` while the Phase 1 schema uses `vector(1536)` |
| `RIVALMAP_FRONTEND_ORIGINS` | Comma-separated browser-origin allowlist |

The database connection switches to the `service_role` role before accessing the private `ai` schema. Keep all database and service-role credentials on the backend; never prefix them with `NEXT_PUBLIC_` or put them in frontend environment variables.

## Phase 1 migration prerequisite

The RAG runtime requires `migrations/005_rag_foundation.sql` to have been applied to the target database. The migration creates a private `ai` schema and a service-role-only `public.rag_hybrid_search` RPC.

**The migration is currently staged in PR #54 and has not been applied to TICRivalmap production.** First apply it to an isolated development database and complete the PostgreSQL/pgvector integration checks. Do not add `ai` to the Supabase Data API exposed schemas.

## Index the current workspace corpus

After the migration is installed in the approved target database:

```bash
python index_rag.py --organization-id <WORKSPACE_UUID>
```

The indexer reads a fixed whitelist of tenant-scoped source tables and creates/upserts document projections, pillar associations, chunks, and idempotent embedding jobs. It does not modify the original intelligence tables. Global news tables without tenant keys are deliberately excluded to avoid cross-tenant leakage. Technology coverage includes assets, scans, tenant-filtered current detections with their linked evidence grouped per detection, change history, and competitor summaries. The underlying evidence table has no tenant key; evidence is fetched only for detection IDs first obtained from the organization-filtered current-detections view.

The indexer can be rerun: unchanged source projections do not create duplicate chunks or embedding jobs. Missing optional source tables are reported per table and do not stop the other adapters.

## Generate embeddings

Embedding generation makes billable OpenAI API calls. Run only after the target database, credentials, source count, and budget have been checked:

```bash
python worker_rag.py --batch-size 10
```

Jobs are claimed with `FOR UPDATE SKIP LOCKED`, processed in bounded embedding batches, and retried with backoff. The worker rejects an embedding model that does not match the 1,536-dimensional Phase 1 vector column.

## Start the API

From the `backend/` directory:

```bash
uvicorn api.app:app --host 0.0.0.0 --port 8000
```

The API retains the existing `X-Api-Key` protection on collector/worker routes. The AI routes validate the user's Supabase access token against Supabase Auth and resolve membership through `public.organization_members`; a client-supplied workspace ID is accepted only if that user is a member.

### Executive Copilot endpoints

- `POST /ai/chat` — ask a grounded question and optionally continue a saved conversation.
- `GET /ai/conversations` — list the authenticated user's conversations in their selected workspace.
- `GET /ai/conversations/{conversation_id}` — retrieve messages and citation snapshots.

Example request body:

```json
{
  "message": "What has changed in Bureau Veritas's technology footprint?",
  "organization_id": "<WORKSPACE_UUID>",
  "pillar_slugs": ["technology-intelligence"],
  "competitor_ids": ["<COMPETITOR_UUID>"]
}
```

Send the current user's Supabase access token in `Authorization: Bearer <access-token>`. `organization_id` is optional for users with one workspace; if the user belongs to multiple workspaces, it must identify one of their memberships. Pillar and competitor filters are validated server-side.

Responses include `answer_mode` (`evidence`, `general`, or `mixed`) and citation objects containing source table, source record, source URL/date when present, pillar labels, and source excerpts. The model is instructed to distinguish retrieved RivalMap evidence from general context and never invent competitor-specific facts.

## Tests

```bash
cd backend
python -m pytest tests/test_rag_runtime.py tests/test_rag_migration_contract.py -q
```

The branch workflow runs these tests without contacting OpenAI or the hosted database. A successful unit-test run does not mean the migration has been applied or that an end-to-end chat is live.
