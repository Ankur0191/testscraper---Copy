"""
LinkedIn Normalization
========================
Maps raw LinkedIn engine output to canonical DB shapes.

Note: The current Supabase schema does not have dedicated LinkedIn tables.
These normalized records are structured ready for persistence once the
DB tables are added (Phase 2 DB migration).

Raw posts fields:  url, author, published, text
Raw jobs fields:   title, company, location, posted, url, job_id

Target shapes (to be added to DB):
  linkedin_posts:  organization_id, competitor_id, url, author, text,
                   published_raw, source_id
  linkedin_jobs:   organization_id, competitor_id, job_id, title, location,
                   posted_raw, url, source_id
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from normalization import NormalizedRecord, NormalizedResult
from sources import SourceRef


def _clean(value: str | None) -> str | None:
    if not value:
        return None
    return re.sub(r"\s+", " ", value).strip() or None


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


_LINKEDIN_BASE = "https://www.linkedin.com"


def normalize_posts(
    raw_records: list[dict[str, Any]],
    organization_id: str,
    competitor_id: str,
) -> NormalizedResult:
    normalized: list[NormalizedRecord] = []

    for raw in raw_records:
        url  = _clean(raw.get("url"))
        text = _clean(raw.get("text"))
        if not url or not text:
            continue

        db_row: dict[str, Any] = {
            "url": url,
            "author": _clean(raw.get("author")),
            "text": text,
            "published_raw": _clean(raw.get("published")),  # "2 days ago" — no parse
        }

        normalized.append(NormalizedRecord(
            db_row=db_row,
            source_ref=SourceRef(
                url=url,
                source_type="linkedin",
                retrieved_at=_now_iso(),
            ),
            raw=raw,
        ))

    return NormalizedResult(
        sub_type="posts",
        records=normalized,
        organization_id=organization_id,
        competitor_id=competitor_id,
        engine_id="linkedin",
    )


def normalize_jobs(
    raw_records: list[dict[str, Any]],
    organization_id: str,
    competitor_id: str,
) -> NormalizedResult:
    normalized: list[NormalizedRecord] = []

    for raw in raw_records:
        title = _clean(raw.get("title"))
        url   = _clean(raw.get("url"))
        if not title:
            continue

        db_row: dict[str, Any] = {
            "job_id": _clean(raw.get("job_id")),
            "title": title,
            "location": _clean(raw.get("location")),
            "posted_raw": _clean(raw.get("posted")),
            "url": url,
        }

        normalized.append(NormalizedRecord(
            db_row=db_row,
            source_ref=SourceRef(
                url=url or _LINKEDIN_BASE,
                source_type="linkedin",
                retrieved_at=_now_iso(),
            ),
            raw=raw,
        ))

    return NormalizedResult(
        sub_type="jobs",
        records=normalized,
        organization_id=organization_id,
        competitor_id=competitor_id,
        engine_id="linkedin",
    )


def normalize_linkedin(
    records_by_key: dict[str, list[dict[str, Any]]],
    organization_id: str,
    competitor_id: str,
) -> list[NormalizedResult]:
    return [
        normalize_posts(records_by_key.get("posts", []), organization_id, competitor_id),
        normalize_jobs(records_by_key.get("jobs", []), organization_id, competitor_id),
    ]
