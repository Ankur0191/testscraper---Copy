"""
Governance Persistence
========================
Upserts normalized governance records to Supabase.

Tables written:
  intelligence_sources       (upsert source, resolve source_id)
  governance_board_members   (upsert on org+competitor+name)
  governance_executives      (upsert on org+competitor+name)
  governance_shareholders    (upsert on org+competitor+name)

NEVER deletes rows before upserting — preserves data on partial scrape failure.
"""
from __future__ import annotations

from typing import Any

from normalization import NormalizedRecord, NormalizedResult


# ── Source resolution ──────────────────────────────────────────────────────────

def _upsert_source(supabase, rec: NormalizedRecord, organization_id: str, competitor_id: str) -> str | None:
    """
    Upsert a row in intelligence_sources for this record's SourceRef.
    Returns the source_id UUID string or None on failure.
    """
    ref = rec.source_ref
    row = ref.to_db_row(organization_id, competitor_id)
    # Attach extracted_evidence if present in metadata
    row["extracted_evidence"] = ref.metadata.get("extracted_evidence")

    try:
        result = supabase.table("intelligence_sources").upsert(
            row,
            on_conflict="organization_id,competitor_id,url",
        ).execute()
        data = result.data
        if data and len(data) > 0:
            return data[0].get("id")
    except Exception as exc:
        print(f"[PERSIST][SOURCE] Failed to upsert source {ref.url}: {exc}")
    return None


def _build_db_row(
    rec: NormalizedRecord,
    organization_id: str,
    competitor_id: str,
    source_id: str | None,
) -> dict[str, Any]:
    row = {
        "organization_id": organization_id,
        "competitor_id": competitor_id,
        "source_id": source_id,
        **rec.db_row,
    }
    return row


# ── Board Members ──────────────────────────────────────────────────────────────

def persist_board_members(
    supabase,
    result: NormalizedResult,
) -> int:
    """Returns number of rows upserted."""
    org_id = result.organization_id
    comp_id = result.competitor_id
    rows: list[dict[str, Any]] = []

    for rec in result.records:
        source_id = _upsert_source(supabase, rec, org_id, comp_id)
        rows.append(_build_db_row(rec, org_id, comp_id, source_id))

    if not rows:
        return 0

    try:
        supabase.table("governance_board_members").upsert(
            rows,
            on_conflict="organization_id,competitor_id,name",
        ).execute()
        print(f"[PERSIST][BOARD] Upserted {len(rows)} board members")
        return len(rows)
    except Exception as exc:
        print(f"[PERSIST][BOARD] Upsert failed: {exc}")
        return 0


# ── Executives ─────────────────────────────────────────────────────────────────

def persist_executives(
    supabase,
    result: NormalizedResult,
) -> int:
    org_id = result.organization_id
    comp_id = result.competitor_id
    rows: list[dict[str, Any]] = []

    for rec in result.records:
        source_id = _upsert_source(supabase, rec, org_id, comp_id)
        rows.append(_build_db_row(rec, org_id, comp_id, source_id))

    if not rows:
        return 0

    try:
        supabase.table("governance_executives").upsert(
            rows,
            on_conflict="organization_id,competitor_id,name",
        ).execute()
        print(f"[PERSIST][EXEC] Upserted {len(rows)} executives")
        return len(rows)
    except Exception as exc:
        print(f"[PERSIST][EXEC] Upsert failed: {exc}")
        return 0


# ── Shareholders ───────────────────────────────────────────────────────────────

def persist_shareholders(
    supabase,
    result: NormalizedResult,
) -> int:
    org_id = result.organization_id
    comp_id = result.competitor_id
    rows: list[dict[str, Any]] = []

    for rec in result.records:
        source_id = _upsert_source(supabase, rec, org_id, comp_id)
        rows.append(_build_db_row(rec, org_id, comp_id, source_id))

    if not rows:
        return 0

    try:
        supabase.table("governance_shareholders").upsert(
            rows,
            on_conflict="organization_id,competitor_id,name",
        ).execute()
        print(f"[PERSIST][SHARE] Upserted {len(rows)} shareholders")
        return len(rows)
    except Exception as exc:
        print(f"[PERSIST][SHARE] Upsert failed: {exc}")
        return 0


# ── Dispatch ───────────────────────────────────────────────────────────────────

_PERSISTERS = {
    "board":        persist_board_members,
    "executives":   persist_executives,
    "shareholders": persist_shareholders,
}


def persist_governance(supabase, normalized_results: list[NormalizedResult]) -> dict[str, int]:
    """
    Persist all governance sub-type results.
    Returns a dict of sub_type → count of rows upserted.
    """
    counts: dict[str, int] = {}
    for result in normalized_results:
        persister = _PERSISTERS.get(result.sub_type)
        if persister:
            counts[result.sub_type] = persister(supabase, result)
        else:
            print(f"[PERSIST][GOV] Unknown sub_type: {result.sub_type}")
    return counts
