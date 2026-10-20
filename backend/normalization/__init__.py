"""
RivalMap — Normalization Layer
================================
Each module in this package maps raw engine output (arbitrary dicts from
scrapers) to the canonical DB schema shapes used by the persistence layer.

Responsibilities:
  - Field name mapping (e.g. scraped "shareholder" → DB "name")
  - Type coercion (e.g. "14.34" str → 14.34 float)
  - Attaching SourceRef objects to each record
  - Setting organization_id and competitor_id context
  - Returning NormalizedResult containers ready for persistence

Normalization must be pure functions (no DB calls, no network calls).
DB writes happen exclusively in the persistence layer.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from sources import SourceRef


@dataclass
class NormalizedRecord:
    """
    A single normalized data record ready for DB persistence.

    db_row:
        Dict of DB column name → value (snake_case, matching Supabase schema).
        Does NOT include organization_id or competitor_id — those are added
        by the persistence layer from the NormalizedResult context.

    source_ref:
        Provenance for this record.  The persistence layer upserts this
        to intelligence_sources and attaches the resulting source_id to db_row.

    raw:
        The original scraper output dict.  Kept for debugging and audit.
        Never written to the primary DB tables — only used if a raw_data
        JSONB column exists on a table.
    """

    db_row: dict[str, Any]
    source_ref: SourceRef
    raw: dict[str, Any] = field(default_factory=dict)


@dataclass
class NormalizedResult:
    """
    Container for all normalized records from a single engine run.

    sub_type:
        The engine sub-type key this result belongs to
        (e.g. "board", "executives", "news", "posts").

    records:
        List of NormalizedRecord ready for upsert.

    organization_id:
        The tenant context — added by the dispatcher before normalization.

    competitor_id:
        The competitor context.

    engine_id:
        Which engine produced these records.
    """

    sub_type: str
    records: list[NormalizedRecord]
    organization_id: str
    competitor_id: str
    engine_id: str
