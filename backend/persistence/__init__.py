"""
RivalMap — Persistence Layer
==============================
Writes NormalizedResult records to Supabase using the service-role client.

Responsibilities:
  - Upsert intelligence_sources rows and resolve source_id
  - Attach source_id to each record before upsert
  - Upsert normalized records using stable natural keys (no duplicates)
  - Never DELETE before upsert (preserves data on partial failure)
  - Log counts but not sensitive field values

All functions receive a supabase client instance — they never create one.
The supabase_client module is responsible for client lifecycle.
"""
