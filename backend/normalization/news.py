"""
News Normalization
===================
Maps raw news engine output to the canonical news_items DB schema.

Raw output fields (from scraper.py):
    title, url, source_url, category, published_at, summary, scraped_at

DB target: news_items
    organization_id, competitor_id, title, summary, url,
    published_at, category, source_id

category mapping:
    "news"         → "news"
    "acquisition"  → "acquisition"
    "announcement" → "announcement"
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


_VALID_CATEGORIES = {"news", "acquisition", "announcement"}


def normalize_news_items(
    raw_records: list[dict[str, Any]],
    sub_type: str,          # "news" | "acquisitions" | "announcements"
    organization_id: str,
    competitor_id: str,
) -> NormalizedResult:
    """
    Normalize a list of raw news scraper records.

    sub_type is used to derive the DB category when the raw record's
    "category" field is absent or inconsistent.
    """
    # Derive canonical DB category from sub_type
    _sub_type_to_category: dict[str, str] = {
        "news": "news",
        "acquisitions": "acquisition",
        "announcements": "announcement",
    }
    default_category = _sub_type_to_category.get(sub_type, "news")

    normalized: list[NormalizedRecord] = []

    for raw in raw_records:
        title = _clean(raw.get("title"))
        url   = _clean(raw.get("url"))
        if not title or not url:
            continue  # skip records without title or url

        # Normalize category
        raw_category = (raw.get("category") or "").lower()
        category = raw_category if raw_category in _VALID_CATEGORIES else default_category

        source_url = _clean(raw.get("source_url")) or url

        db_row: dict[str, Any] = {
            "title": title,
            "url": url,
            "summary": _clean(raw.get("summary")),
            "category": category,
            "published_at": raw.get("published_at"),  # may be None
        }

        normalized.append(NormalizedRecord(
            db_row=db_row,
            source_ref=SourceRef(
                url=source_url,
                source_type="news",
                retrieved_at=raw.get("scraped_at") or _now_iso(),
            ),
            raw=raw,
        ))

    return NormalizedResult(
        sub_type=sub_type,
        records=normalized,
        organization_id=organization_id,
        competitor_id=competitor_id,
        engine_id="news",
    )


def normalize_news(
    records_by_key: dict[str, list[dict[str, Any]]],
    organization_id: str,
    competitor_id: str,
) -> list[NormalizedResult]:
    return [
        normalize_news_items(
            records_by_key.get(key, []), key, organization_id, competitor_id
        )
        for key in ("news", "acquisitions", "announcements")
    ]
