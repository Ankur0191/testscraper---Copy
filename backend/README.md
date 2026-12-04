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

**The migration is merged into `main` but has not been applied to TICRivalmap production.** Apply it only to an isolated development database and complete the PostgreSQL/pgvector integration checks. Do not add `ai` to the Supabase Data API exposed schemas.

## Local development database (no Supabase compute charge)

The Free Supabase organization currently has its two active project slots in use. To avoid a hosted development branch or a third running project, use the local PostgreSQL/pgvector container for the first pilot.

Prerequisite: Docker Desktop with Docker Compose available.

From the repository root:

```bash
docker compose -f docker-compose.rag-local.yml up -d
```

On first start, the container creates a disposable Supabase-compatible reference schema and applies `005_rag_foundation.sql`. It is bound to `127.0.0.1:54329`; it is not exposed to your network. The container uses a local-only password by default.

In `backend/.env`, keep `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` pointed at the TICRivalmap project for source reads, and set the database connection to the local container:

```dotenv
SUPABASE_DB_URL=postgresql://postgres:rag-local-only-password@127.0.0.1:54329/rivalmap_rag_dev
```

Copy only the workspace's organization, competitor and member reference rows into the local database:

```bash
cd backend
python sync_rag_workspace.py --organization-id 00000000-0000-0000-0000-000000000001
```

This command reads those reference rows from Supabase and writes them only to the local PostgreSQL database. It does not copy intelligence records, credentials, access tokens, or embeddings. The indexer will read source intelligence from Supabase but write its RAG projection to the local database.

To stop the local database while keeping its data:

```bash
docker compose -f docker-compose.rag-local.yml stop
```

To remove the local database and all pilot data permanently:

```bash
docker compose -f docker-compose.rag-local.yml down -v
```

This local workflow does not create a Supabase project, development branch, or recurring cloud compute charge.

## Index the current workspace corpus

Run a read-only corpus preview first. It reads the tenant's source rows but does not connect to PostgreSQL, write any documents/jobs, or call OpenAI:

```bash
python index_rag.py --organization-id <WORKSPACE_UUID> --dry-run
```

Review the per-table document counts, words and estimated chunk counts. Only after a separate development database is provisioned and the preview is approved should you run:

```bash
python index_rag.py --organization-id <WORKSPACE_UUID>
```

The indexer reads a fixed whitelist of tenant-scoped source tables and creates/upserts document projections, pillar associations, chunks, and idempotent embedding jobs. It does not modify the original intelligence tables. Global news tables without tenant keys are deliberately excluded to avoid cross-tenant leakage. Technology coverage includes assets, scans, tenant-filtered current detections with their linked evidence grouped per detection, change history, and competitor summaries. The underlying evidence table has no tenant key; evidence is fetched only for detection IDs first obtained from the organization-filtered current-detections view.

Both `hiring_jobs` and `career_jobs` remain available as adapters, but career-job rows are skipped when their canonical URL is already represented in hiring jobs. Likewise, `news_events` remains available, but event rows are skipped when the same company/title is already represented in developments. Unmatched rows from either secondary source are still indexed. This preserves coverage for future workspaces while preventing the duplicate records found in the current Bureau Veritas workspace from being embedded twice.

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

The CI workflow runs these tests against a disposable PostgreSQL/pgvector service and without contacting OpenAI or the hosted TICRivalmap database. A successful test run does not mean the migration has been applied to the user's hosted database or that an end-to-end chat is live.
