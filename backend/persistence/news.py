"""
News Persistence
==================
Upserts normalized news records to the news_items table.

Natural dedup key: (organization_id, competitor_id, url)
Fallback for items without url: (organization_id, competitor_id, title)
"""
from __future__ import annotations

from typing import Any

from normalization import NormalizedRecord, NormalizedResult


def _upsert_source(supabase, rec: NormalizedRecord, organization_id: str, competitor_id: str) -> str | None:
    ref = rec.source_ref
    row = ref.to_db_row(organization_id, competitor_id)
    try:
        result = supabase.table("intelligence_sources").upsert(
            row,
            on_conflict="organization_id,competitor_id,url",
        ).execute()
        data = result.data
        if data and len(data) > 0:
            return data[0].get("id")
    except Exception as exc:
        print(f"[PERSIST][SOURCE] {exc}")
    return None


def persist_news(supabase, normalized_results: list[NormalizedResult]) -> dict[str, int]:
    """
    Persist all news sub-type results (news, acquisitions, announcements).
    """
    counts: dict[str, int] = {}

    for result in normalized_results:
        org_id  = result.organization_id
        comp_id = result.competitor_id
        rows: list[dict[str, Any]] = []

        for rec in result.records:
            source_id = _upsert_source(supabase, rec, org_id, comp_id)
            row: dict[str, Any] = {
                "organization_id": org_id,
                "competitor_id": comp_id,
                "source_id": source_id,
                **rec.db_row,
            }
            rows.append(row)

        if not rows:
            counts[result.sub_type] = 0
            continue

        # Use url as dedup key; rows without url fall back to title dedup
        rows_with_url    = [r for r in rows if r.get("url")]
        rows_without_url = [r for r in rows if not r.get("url")]

        total = 0
        try:
            if rows_with_url:
                supabase.table("news_items").upsert(
                    rows_with_url,
                    on_conflict="organization_id,competitor_id,url",
                ).execute()
                total += len(rows_with_url)
        except Exception as exc:
            print(f"[PERSIST][NEWS][{result.sub_type}] URL-keyed upsert failed: {exc}")

        try:
            if rows_without_url:
                supabase.table("news_items").upsert(
                    rows_without_url,
                    on_conflict="organization_id,competitor_id,title",
                ).execute()
                total += len(rows_without_url)
        except Exception as exc:
            print(f"[PERSIST][NEWS][{result.sub_type}] Title-keyed upsert failed: {exc}")

        counts[result.sub_type] = total
        print(f"[PERSIST][NEWS][{result.sub_type}] Upserted {total} items")

    return counts
