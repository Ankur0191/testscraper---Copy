"""
Governance Normalization
==========================
Maps raw governance engine output to canonical DB schema shapes.

Raw output key differences that require normalization:
  - board/executives:  "name", "role", "scope", "source_url", "profile_url",
                       "image_url", "biography", "evidence"
  - shareholders:      "shareholder" (≠ "name"), "percentage", "unit",
                       "as_of", "source_url", "evidence"

DB target tables:
  - governance_board_members
  - governance_executives
  - governance_shareholders

All functions are pure — no DB or network calls.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from normalization import NormalizedRecord, NormalizedResult
from sources import SourceRef


# ── Helpers ────────────────────────────────────────────────────────────────────

def _clean(value: str | None) -> str | None:
    if not value:
        return None
    return re.sub(r"\s+", " ", value).strip() or None


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _source_ref_from_url(url: str) -> SourceRef:
    return SourceRef(
        url=url,
        source_type="company_website",
        retrieved_at=_now_iso(),
    )


# ── Board Members ──────────────────────────────────────────────────────────────

def normalize_board_members(
    raw_records: list[dict[str, Any]],
    organization_id: str,
    competitor_id: str,
) -> NormalizedResult:
    """
    Maps scraper output from board.py to governance_board_members schema.

    Raw fields:
        name, role, scope, source_url, profile_url, image_url, biography, evidence
    DB columns:
        name, role, sub_role, profile_url, source_id (set by persistence)
    """
    normalized: list[NormalizedRecord] = []

    for raw in raw_records:
        name = _clean(raw.get("name"))
        role = _clean(raw.get("role"))
        if not name or not role:
            continue  # skip malformed records silently

        source_url = raw.get("source_url") or ""
        db_row: dict[str, Any] = {
            "name": name,
            "role": role,
            "sub_role": _clean(raw.get("scope")),   # "board", "management" → sub_role
            "profile_url": _clean(raw.get("profile_url")),
            # source_id: set by persistence layer after upserting intelligence_sources
        }

        normalized.append(NormalizedRecord(
            db_row=db_row,
            source_ref=_source_ref_from_url(source_url),
            raw=raw,
        ))

    return NormalizedResult(
        sub_type="board",
        records=normalized,
        organization_id=organization_id,
        competitor_id=competitor_id,
        engine_id="governance",
    )


# ── Executives ────────────────────────────────────────────────────────────────

def normalize_executives(
    raw_records: list[dict[str, Any]],
    organization_id: str,
    competitor_id: str,
) -> NormalizedResult:
    """
    Maps scraper output from executives.py to governance_executives schema.
    Same field shape as board members.
    """
    normalized: list[NormalizedRecord] = []

    for raw in raw_records:
        name = _clean(raw.get("name"))
        role = _clean(raw.get("role"))
        if not name or not role:
            continue

        source_url = raw.get("source_url") or ""
        db_row: dict[str, Any] = {
            "name": name,
            "role": role,
            "sub_role": _clean(raw.get("scope")),
            "profile_url": _clean(raw.get("profile_url")),
        }

        normalized.append(NormalizedRecord(
            db_row=db_row,
            source_ref=_source_ref_from_url(source_url),
            raw=raw,
        ))

    return NormalizedResult(
        sub_type="executives",
        records=normalized,
        organization_id=organization_id,
        competitor_id=competitor_id,
        engine_id="governance",
    )


# ── Shareholders ──────────────────────────────────────────────────────────────

def normalize_shareholders(
    raw_records: list[dict[str, Any]],
    organization_id: str,
    competitor_id: str,
) -> NormalizedResult:
    """
    Maps scraper output from shareholders.py to governance_shareholders schema.

    Key normalization: raw field "shareholder" → DB field "name"
    """
    normalized: list[NormalizedRecord] = []

    for raw in raw_records:
        # NOTE: shareholders.py uses "shareholder" not "name"
        name = _clean(raw.get("shareholder") or raw.get("name"))
        if not name:
            continue

        raw_pct = raw.get("percentage")
        try:
            percentage = float(raw_pct) if raw_pct is not None else None
        except (TypeError, ValueError):
            percentage = None

        if percentage is None or not (0 < percentage <= 100):
            continue

        source_url = raw.get("source_url") or raw.get("final_url") or ""
        db_row: dict[str, Any] = {
            "name": name,
            "percentage": percentage,
            "as_of_date": _clean(raw.get("as_of")),
            # previous_percentage: not available from scraper — left NULL
        }

        source_ref = SourceRef(
            url=source_url,
            source_type="company_website",
            retrieved_at=_now_iso(),
        )
        # Embed evidence text as extracted_evidence on the source row
        evidence = _clean(raw.get("evidence"))
        if evidence:
            source_ref.metadata["extracted_evidence"] = evidence

        normalized.append(NormalizedRecord(
            db_row=db_row,
            source_ref=source_ref,
            raw=raw,
        ))

    return NormalizedResult(
        sub_type="shareholders",
        records=normalized,
        organization_id=organization_id,
        competitor_id=competitor_id,
        engine_id="governance",
    )


# ── Dispatch ──────────────────────────────────────────────────────────────────

def normalize_governance(
    records_by_key: dict[str, list[dict[str, Any]]],
    organization_id: str,
    competitor_id: str,
) -> list[NormalizedResult]:
    """
    Normalize all governance sub-types at once.
    Returns one NormalizedResult per sub-type.
    """
    return [
        normalize_board_members(
            records_by_key.get("board", []), organization_id, competitor_id
        ),
        normalize_executives(
            records_by_key.get("executives", []), organization_id, competitor_id
        ),
        normalize_shareholders(
            records_by_key.get("shareholders", []), organization_id, competitor_id
        ),
    ]
