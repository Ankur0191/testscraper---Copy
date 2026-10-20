"""
LinkedIn Persistence — STUB
==============================
The current Supabase schema does not include dedicated LinkedIn tables.

This module is ready to write data when the DB migration adds:
  linkedin_posts:   organization_id, competitor_id, url, author, text,
                    published_raw, source_id
  linkedin_jobs:    organization_id, competitor_id, job_id, title, location,
                    posted_raw, url, source_id

DB migration to add:
  CREATE TABLE linkedin_posts (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    competitor_id   UUID NOT NULL REFERENCES competitors(id),
    url             TEXT NOT NULL,
    author          TEXT,
    text            TEXT,
    published_raw   TEXT,
    source_id       UUID REFERENCES intelligence_sources(id),
    scraped_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id, competitor_id, url)
  );

  CREATE TABLE linkedin_jobs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    competitor_id   UUID NOT NULL REFERENCES competitors(id),
    job_id          TEXT,
    title           TEXT NOT NULL,
    location        TEXT,
    posted_raw      TEXT,
    url             TEXT,
    source_id       UUID REFERENCES intelligence_sources(id),
    scraped_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id, competitor_id, url)
  );

Until that migration runs, persist_linkedin() logs what it would write.
"""
from __future__ import annotations

from normalization import NormalizedResult

_TABLES_EXIST = False   # Set to True after DB migration is applied


def persist_linkedin(supabase, normalized_results: list[NormalizedResult]) -> dict[str, int]:
    """
    Persist LinkedIn posts and jobs.

    When _TABLES_EXIST is False, logs the record counts but does not write.
    This prevents crashes during the migration window.
    """
    counts: dict[str, int] = {}

    for result in normalized_results:
        if not _TABLES_EXIST:
            counts[result.sub_type] = 0
            print(
                f"[PERSIST][LI][{result.sub_type}] "
                f"Skipped {len(result.records)} records — "
                "linkedin tables not yet in schema. "
                "Add DB migration and set _TABLES_EXIST=True."
            )
            continue

        # ── Post-migration implementation ──────────────────────────────────────
        table = "linkedin_posts" if result.sub_type == "posts" else "linkedin_jobs"
        conflict_col = "organization_id,competitor_id,url"
        org_id  = result.organization_id
        comp_id = result.competitor_id
        rows = [
            {"organization_id": org_id, "competitor_id": comp_id, **rec.db_row}
            for rec in result.records
        ]
        if rows:
            try:
                supabase.table(table).upsert(rows, on_conflict=conflict_col).execute()
                counts[result.sub_type] = len(rows)
                print(f"[PERSIST][LI][{result.sub_type}] Upserted {len(rows)}")
            except Exception as exc:
                print(f"[PERSIST][LI][{result.sub_type}] Upsert failed: {exc}")
                counts[result.sub_type] = 0
        else:
            counts[result.sub_type] = 0

    return counts
