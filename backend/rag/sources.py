"""Whitelisted public-table adapters for the first RivalMap RAG corpus."""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any

PILLAR_SLUGS = (
    "business-description",
    "financial-intelligence",
    "ma-intelligence",
    "business-insights",
    "governance-intelligence",
    "commercial-intelligence",
    "digital-social-intelligence",
    "business-clients-intelligence",
    "threat-predictive-ai",
    "corporate-intelligence",
    "technology-intelligence",
    "market-competitive",
)


@dataclass(frozen=True)
class SourceSpec:
    table: str
    scope: str  # organization, competitor, or company_ref
    title_fields: tuple[str, ...]
    content_fields: tuple[str, ...]
    pillars: tuple[str, ...]
    date_field: str | None = None
    url_field: str | None = None
    source_name_field: str | None = None
    competitor_field: str | None = "competitor_id"
    id_field: str = "id"


SOURCES = (
    SourceSpec("competitors", "organization", ("name",), ("description", "domain", "website", "revenue", "employees", "growth", "core_business", "key_markets"), ("business-description", "corporate-intelligence", "market-competitive"), competitor_field=None),
    SourceSpec("business_model_canvases", "organization", ("content",), ("content",), ("business-description", "business-insights", "commercial-intelligence"), date_field="updated_at"),
    SourceSpec("developments", "company_ref", ("title",), ("summary", "why_it_matters", "category", "event_type", "geography", "business_line", "details"), ("market-competitive", "business-insights"), date_field="published_at", url_field="source_url", source_name_field="source_title", competitor_field="company_id"),
    SourceSpec("news_items", "organization", ("title",), ("summary", "category"), ("market-competitive", "business-insights"), date_field="published_at", url_field="url", source_name_field="source_id"),
    SourceSpec("news_events", "company_ref", ("title",), ("summary", "event_type", "category", "geography", "business_line", "target"), ("market-competitive", "business-insights"), date_field="created_at", competitor_field="company_id"),
    SourceSpec("financial_facts", "competitor", ("metric_name",), ("value", "unit", "original_value_text", "normalized_value", "normalized_currency", "period_type", "fiscal_year", "fiscal_period", "segment_name", "geographic_region", "source_section", "validation_status", "calculation_formula"), ("financial-intelligence",), date_field="updated_at"),
    SourceSpec("financial_commentary", "competitor", ("topic",), ("subtopic", "statement", "sentiment", "direction", "business_area", "geographic_region", "fiscal_year", "fiscal_period"), ("financial-intelligence",), date_field="created_at"),
    SourceSpec("financial_guidance", "competitor", ("metric_code",), ("guidance_text", "target_value", "target_low", "target_high", "target_currency", "target_unit", "fiscal_year", "guidance_period", "status"), ("financial-intelligence",), date_field="announced_at"),
    SourceSpec("financial_segments", "competitor", ("segment_name",), ("segment_type", "comparable_tic_category", "revenue", "revenue_currency", "revenue_growth", "organic_growth", "operating_profit", "operating_margin", "fiscal_year", "fiscal_period", "validation_status"), ("financial-intelligence",), date_field="created_at"),
    SourceSpec("financial_signals", "competitor", ("signal_title",), ("signal_summary", "signal_type", "signal_strength", "direction", "severity", "metric_code", "fiscal_year", "fiscal_period", "evidence", "calculation", "status"), ("financial-intelligence",), date_field="created_at"),
    SourceSpec("governance_board_members", "organization", ("name",), ("role", "sub_role", "since", "nationality", "highlight_importance", "highlight_signal_type", "highlight_reason"), ("governance-intelligence", "corporate-intelligence"), url_field="profile_url"),
    SourceSpec("governance_executives", "organization", ("name",), ("role", "sub_role", "since"), ("governance-intelligence", "corporate-intelligence"), url_field="profile_url"),
    SourceSpec("governance_shareholders", "organization", ("name",), ("percentage", "previous_percentage", "as_of_date"), ("governance-intelligence", "corporate-intelligence"), date_field="as_of_date"),
    SourceSpec("hiring_jobs", "organization", ("title",), ("description", "location", "city", "country", "department", "job_category", "employment_type", "work_arrangement", "company_name", "company_verified"), ("business-insights", "corporate-intelligence"), date_field="posted_at", url_field="canonical_url", source_name_field="source_portal"),
    SourceSpec("career_jobs", "organization", ("title",), ("description", "location", "employment_type", "work_arrangement", "department", "seniority", "company_name", "company_domain", "source_type"), ("business-insights", "corporate-intelligence"), date_field="posted_at", url_field="canonical_url", source_name_field="source_type", competitor_field="company_id"),
    SourceSpec("industrial_facilities", "organization", ("canonical_name",), ("normalized_name", "facility_type", "address", "city", "region", "country", "discovery_status"), ("business-insights", "corporate-intelligence"), date_field="last_verified_at", url_field="source_url", source_name_field="source_title"),
    SourceSpec("technology_intelligence_findings", "organization", ("item_name",), ("pillar", "category", "description", "manufacturer", "model", "operational_role", "location", "evidence_type", "status", "extra"), ("technology-intelligence",), date_field="source_published_at", url_field="source_url", source_name_field="source_title"),
    SourceSpec("technology_assets", "organization", ("hostname",), ("asset_type", "environment", "first_seen_at", "last_seen_at", "is_active"), ("technology-intelligence",), date_field="last_seen_at"),
    SourceSpec("technology_scans", "organization", ("status",), ("started_at", "completed_at", "target_count", "active_asset_count", "observed_asset_count", "error_count", "metadata"), ("technology-intelligence",), date_field="completed_at"),
    SourceSpec("technology_change_history", "organization", ("technology", "change_type"), ("competitor_name", "hostname", "environment", "change_type", "technology", "previous_value", "current_value"), ("technology-intelligence",), date_field="detected_at", id_field="change_event_id"),
    SourceSpec("technology_competitor_current_summary", "organization", ("competitor_name",), ("asset_count", "assets_with_observation", "unobserved_assets", "technology_count", "detection_count", "last_observed_at"), ("technology-intelligence",), date_field="last_observed_at", id_field="competitor_id"),
    SourceSpec("technology_evidence", "technology_evidence", ("technology",), ("category", "vendor", "version", "hostname", "asset_type", "environment", "status_code", "observed_at", "evidence_items"), ("technology-intelligence",), date_field="observed_at", source_name_field="competitor_name"),
    SourceSpec("social_posts", "organization", ("post_text",), ("platform", "author_username", "tracked_handle", "post_type", "language", "public_metrics"), ("digital-social-intelligence", "business-insights"), date_field="published_at", url_field="post_url", source_name_field="platform"),
)


def _string(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (dict, list, tuple)):
        return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)
    return str(value)


def _normalise(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


def resolve_competitor_id(row: dict[str, Any], spec: SourceSpec, competitors: list[dict[str, Any]]) -> str | None:
    if spec.table == "competitors" and row.get("id"):
        return str(row["id"])
    direct = row.get("competitor_id")
    if direct:
        return str(direct)
    ref = (
        row.get(spec.competitor_field or "")
        if spec.competitor_field not in (None, "competitor_id")
        else None
    )
    if ref:
        ref_text = str(ref)
        for competitor in competitors:
            if ref_text in {str(competitor.get("id")), str(competitor.get("slug"))}:
                return str(competitor["id"])
        ref_norm = _normalise(ref_text)
        for competitor in competitors:
            if ref_norm and ref_norm in {
                _normalise(str(competitor.get("name", ""))),
                _normalise(str(competitor.get("slug", ""))),
            }:
                return str(competitor["id"])
        return None
    company_name = _normalise(str(row.get("company_name") or row.get("name") or ""))
    if company_name:
        for competitor in competitors:
            if company_name in {
                _normalise(str(competitor.get("name", ""))),
                _normalise(str(competitor.get("slug", ""))),
            }:
                return str(competitor["id"])
    return None


def classify_pillars(base: tuple[str, ...], row: dict[str, Any]) -> list[str]:
    text = " ".join(_string(row.get(key)) for key in (
        "title", "summary", "description", "category", "event_type", "signal_type",
        "signal_title", "signal_summary", "topic", "statement", "business_line",
        "post_text", "content", "role", "target",
    )).lower()
    pillars = set(base)
    if any(term in text for term in ("acquisition", "acquire", "merger", "merged", "joint venture", "divestiture", "takeover", "m&a")):
        pillars.add("ma-intelligence")
    if any(term in text for term in ("customer", "client", "contract", "tender", "supplier", "partnership", "renewal", "framework agreement")):
        pillars.update(("commercial-intelligence", "business-clients-intelligence"))
    if any(term in text for term in ("cyber", "breach", "lawsuit", "litigation", "recall", "regulatory fine", "sanction", "risk", "incident", "data leak")):
        pillars.add("threat-predictive-ai")
    return [slug for slug in PILLAR_SLUGS if slug in pillars]


def build_document(row: dict[str, Any], spec: SourceSpec, competitor_id: str | None) -> dict[str, Any] | None:
    record_id = row.get(spec.id_field)
    if not record_id:
        return None
    title = next((_string(row.get(key)).strip() for key in spec.title_fields if row.get(key) is not None and _string(row.get(key)).strip()), spec.table.replace("_", " ").title())
    sections = []
    for field in spec.content_fields:
        value = row.get(field)
        rendered = _string(value).strip()
        if rendered and rendered not in {"{}", "[]"}:
            sections.append(f"{field.replace('_', ' ').title()}: {rendered}")
    body = "\n".join(sections)
    content = f"Title: {title}" + (f"\n{body}" if body else "")
    content = content[:24000]
    date_value = row.get(spec.date_field) if spec.date_field else None
    url_value = row.get(spec.url_field) if spec.url_field else None
    source_value = row.get(spec.source_name_field) if spec.source_name_field else None
    if spec.table == "competitors":
        source_value = row.get("name")
    metadata = {
        "source_adapter": spec.table,
        "category": row.get("category"),
        "event_type": row.get("event_type"),
        "department": row.get("department"),
        "job_category": row.get("job_category"),
        "location": row.get("location") or row.get("geography"),
        "company_name": row.get("company_name") or row.get("name"),
        "source_date_status": "unknown" if not date_value else "verified",
    }
    metadata = {key: value for key, value in metadata.items() if value is not None}
    digest_input = json.dumps(
        {
            "title": title,
            "content": content,
            "competitor_id": competitor_id,
            "pillar_slugs": classify_pillars(spec.pillars, row),
            "metadata": metadata,
            "source_name": source_value,
            "canonical_url": url_value,
            "source_published_at": date_value,
            "source_reliability": row.get("source_reliability") or row.get("reliability"),
            "confidence": row.get("confidence") or row.get("confidence_score"),
            "importance": row.get("importance"),
        },
        sort_keys=True,
        ensure_ascii=False,
        default=str,
    )
    return {
        "source_record_id": str(record_id),
        "competitor_id": competitor_id,
        "title": title[:500],
        "content": content,
        "source_name": _string(source_value)[:500] or None,
        "source_type": spec.table,
        "canonical_url": _string(url_value)[:2000] or None,
        "source_published_at": _string(date_value) or None,
        "source_date_status": "verified" if date_value else "unknown",
        "source_reliability": row.get("source_reliability") or row.get("reliability"),
        "confidence": row.get("confidence") or row.get("confidence_score"),
        "importance": row.get("importance"),
        "content_hash": hashlib.sha256(digest_input.encode("utf-8")).hexdigest(),
        "metadata": metadata,
        "pillar_slugs": classify_pillars(spec.pillars, row),
    }
