"""
RivalMap — Source Abstraction Layer
=====================================
Defines SourceRef — the lightweight provenance record attached to every
normalized intelligence datum.

The source layer is deliberately thin.  It describes *where* data came from
without knowing *how* to fetch it (that belongs in individual source modules
or engine adapters).

Source type hierarchy for the financial engine priority chain:
  structured_regulatory > xbrl > ixbrl > regulatory_html > company_ir
  > annual_report > filing_document > pdf > ocr
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

# ── Source type literals ───────────────────────────────────────────────────────
# Add new source types here (not in engine or normalization files) so the
# canonical list stays in one place.

SourceType = Literal[
    "company_website",
    "regulatory_filing",
    "xbrl",
    "ixbrl",
    "annual_report",
    "earnings_release",
    "investor_presentation",
    "financial_api",
    "news",
    "linkedin",
    "theorg",
    "demo",
]

# Priority order for financial source fallback chain (lower index = higher priority)
FINANCIAL_SOURCE_PRIORITY: list[SourceType] = [
    "regulatory_filing",
    "xbrl",
    "ixbrl",
    "company_website",   # IR page / regulatory HTML
    "annual_report",
    "investor_presentation",
    "financial_api",
]


@dataclass
class SourceRef:
    """
    Lightweight provenance descriptor.

    Every normalized intelligence record carries a SourceRef so RivalMap can
    answer "where did this number/claim come from?" without storing full
    document bodies in the main DB.

    The SourceRef maps directly to the intelligence_sources table.  The
    persistence layer is responsible for creating/upserting the DB row and
    attaching the resulting source_id to each normalized record.
    """

    url: str
    source_type: SourceType
    title: str | None = None
    provider: str | None = None          # e.g. "SEC EDGAR", "Companies House"
    jurisdiction: str | None = None      # e.g. "US", "UK", "EU"
    reliability: Literal["high", "medium", "low"] = "high"
    published_at: str | None = None      # ISO-8601 publication date
    retrieved_at: str | None = None      # ISO-8601 fetch timestamp
    #: Free-form bag for source-specific identifiers (e.g. CIK, accession number)
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_db_row(
        self,
        organization_id: str,
        competitor_id: str,
    ) -> dict[str, Any]:
        """
        Convert to a dict suitable for upsert into intelligence_sources.
        The caller supplies the tenant/competitor context.
        """
        return {
            "organization_id": organization_id,
            "competitor_id": competitor_id,
            "type": self.source_type,
            "url": self.url,
            "title": self.title or self.url,
            "published_at": self.published_at,
            "extracted_evidence": None,  # filled by normalization when available
        }
