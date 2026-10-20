"""
RivalMap Financial Intelligence
Financial source definitions and reliability rules.

This module contains:
- Supported financial source types
- Reliability scores
- Source classification helpers
- Source metadata contracts

It does NOT perform scraping.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Optional


# ============================================================
# SOURCE TYPES
# ============================================================


class FinancialSourceType(str, Enum):
    """Canonical financial source categories."""

    ANNUAL_REPORT = "annual_report"
    QUARTERLY_RESULTS = "quarterly_results"
    HALF_YEAR_RESULTS = "half_year_results"
    REGULATORY_FILING = "regulatory_filing"
    INVESTOR_PRESENTATION = "investor_presentation"
    EARNINGS_RELEASE = "earnings_release"
    COMPANY_FINANCIAL_PAGE = "company_financial_page"
    PRESS_RELEASE = "press_release"
    OTHER = "other"


# ============================================================
# RELIABILITY
# ============================================================


SOURCE_RELIABILITY: dict[FinancialSourceType, float] = {
    # Primary audited / regulatory material
    FinancialSourceType.ANNUAL_REPORT: 1.00,
    FinancialSourceType.REGULATORY_FILING: 1.00,

    # Official company financial disclosures
    FinancialSourceType.QUARTERLY_RESULTS: 0.98,
    FinancialSourceType.HALF_YEAR_RESULTS: 0.98,
    FinancialSourceType.EARNINGS_RELEASE: 0.95,
    FinancialSourceType.INVESTOR_PRESENTATION: 0.90,
    FinancialSourceType.COMPANY_FINANCIAL_PAGE: 0.90,
    FinancialSourceType.PRESS_RELEASE: 0.85,

    # Unknown / fallback
    FinancialSourceType.OTHER: 0.50,
}


# ============================================================
# SOURCE PRIORITY
# ============================================================

SOURCE_PRIORITY: dict[FinancialSourceType, int] = {
    FinancialSourceType.ANNUAL_REPORT: 1,
    FinancialSourceType.REGULATORY_FILING: 1,

    FinancialSourceType.QUARTERLY_RESULTS: 2,
    FinancialSourceType.HALF_YEAR_RESULTS: 2,

    FinancialSourceType.EARNINGS_RELEASE: 3,
    FinancialSourceType.INVESTOR_PRESENTATION: 4,

    FinancialSourceType.COMPANY_FINANCIAL_PAGE: 5,
    FinancialSourceType.PRESS_RELEASE: 6,

    FinancialSourceType.OTHER: 99,
}


# ============================================================
# SOURCE REF
# ============================================================


@dataclass(slots=True)
class FinancialSourceRef:
    """
    Represents one discovered financial source.

    This is intentionally source-oriented rather than tied to
    Supabase so discovery/extraction can remain independently testable.
    """

    competitor_id: str

    source_type: FinancialSourceType

    title: str
    url: str

    publisher: Optional[str] = None

    document_date: Optional[str] = None

    fiscal_year: Optional[int] = None
    fiscal_period: Optional[str] = None

    published_at: Optional[str] = None

    document_hash: Optional[str] = None

    metadata: dict[str, Any] = field(default_factory=dict)

    @property
    def reliability_score(self) -> float:
        """Return the configured reliability for this source type."""
        return SOURCE_RELIABILITY[self.source_type]

    @property
    def priority(self) -> int:
        """Return discovery priority for this source type."""
        return SOURCE_PRIORITY[self.source_type]

    def to_dict(self) -> dict[str, Any]:
        """
        Convert source reference to a persistence-friendly dictionary.
        """
        return {
            "competitor_id": self.competitor_id,
            "source_type": self.source_type.value,
            "title": self.title,
            "url": self.url,
            "publisher": self.publisher,
            "document_date": self.document_date,
            "fiscal_year": self.fiscal_year,
            "fiscal_period": self.fiscal_period,
            "published_at": self.published_at,
            "document_hash": self.document_hash,
            "reliability_score": self.reliability_score,
            "metadata": self.metadata,
        }


# ============================================================
# SOURCE CLASSIFICATION
# ============================================================


def classify_financial_source(
    *,
    url: str,
    title: str = "",
    content_type: Optional[str] = None,
) -> FinancialSourceType:
    """
    Best-effort classification of a financial source.

    This function is deliberately conservative. Discovery may not know
    the exact source type initially, so we use URL/title signals.

    The result can later be overridden by a stronger source detector.
    """

    haystack = " ".join(
        part.strip().lower()
        for part in [url, title, content_type or ""]
        if part
    )

    # Regulatory documents
    regulatory_terms = (
        "sec.gov",
        "regulatory",
        "regulator",
        "filing",
        "annual filing",
        "exchange filing",
        "6-k",
        "20-f",
        "10-k",
        "10-q",
    )

    if any(term in haystack for term in regulatory_terms):
        return FinancialSourceType.REGULATORY_FILING

    # Annual reports
    if any(
        term in haystack
        for term in (
            "annual report",
            "annual-report",
            "annual_report",
            "yearly report",
        )
    ):
        return FinancialSourceType.ANNUAL_REPORT

    # Quarterly results
    if any(
        term in haystack
        for term in (
            "quarterly results",
            "quarterly-result",
            "quarterly_results",
            "q1 results",
            "q2 results",
            "q3 results",
            "q4 results",
        )
    ):
        return FinancialSourceType.QUARTERLY_RESULTS

    # Half-year / interim reporting
    if any(
        term in haystack
        for term in (
            "half-year",
            "half year",
            "half_year",
            "interim results",
            "interim report",
        )
    ):
        return FinancialSourceType.HALF_YEAR_RESULTS

    # Earnings releases
    if any(
        term in haystack
        for term in (
            "earnings release",
            "earnings-release",
            "financial results",
            "full-year results",
            "full year results",
            "results announcement",
        )
    ):
        return FinancialSourceType.EARNINGS_RELEASE

    # Investor presentations
    if any(
        term in haystack
        for term in (
            "investor presentation",
            "investor-presentation",
            "investor_deck",
            "results presentation",
            "analyst presentation",
        )
    ):
        return FinancialSourceType.INVESTOR_PRESENTATION

    # Company financial pages
    if any(
        term in haystack
        for term in (
            "financials",
            "financial results",
            "investor relations",
            "investor-relations",
            "investors",
        )
    ):
        return FinancialSourceType.COMPANY_FINANCIAL_PAGE

    # Press releases
    if any(
        term in haystack
        for term in (
            "press release",
            "press-release",
            "newsroom",
            "/news/",
            "/press/",
        )
    ):
        return FinancialSourceType.PRESS_RELEASE

    return FinancialSourceType.OTHER


# ============================================================
# SOURCE VALIDATION
# ============================================================


def validate_source_ref(source: FinancialSourceRef) -> list[str]:
    """
    Validate a discovered source before persistence.

    Returns a list of validation errors.
    An empty list means the source is valid.
    """

    errors: list[str] = []

    if not source.competitor_id.strip():
        errors.append("competitor_id is required")

    if not source.title.strip():
        errors.append("title is required")

    if not source.url.strip():
        errors.append("url is required")

    if not source.url.startswith(("http://", "https://")):
        errors.append("url must start with http:// or https://")

    if source.fiscal_year is not None:
        if source.fiscal_year < 1900 or source.fiscal_year > 2200:
            errors.append("fiscal_year is outside the supported range")

    return errors


# ============================================================
# SOURCE SELECTION
# ============================================================


def rank_sources(
    sources: list[FinancialSourceRef],
) -> list[FinancialSourceRef]:
    """
    Rank sources from strongest to weakest.

    Ranking order:
    1. Reliability
    2. Explicit source priority
    3. Newer fiscal year
    """

    return sorted(
        sources,
        key=lambda source: (
            -source.reliability_score,
            source.priority,
            -(source.fiscal_year or 0),
        ),
    )


# ============================================================
# DEDUPLICATION
# ============================================================


def deduplicate_sources(
    sources: list[FinancialSourceRef],
) -> list[FinancialSourceRef]:
    """
    Remove duplicate source URLs while preserving the strongest source
    representation.
    """

    by_url: dict[str, FinancialSourceRef] = {}

    for source in sources:
        normalized_url = source.url.strip().rstrip("/")

        existing = by_url.get(normalized_url)

        if existing is None:
            by_url[normalized_url] = source
            continue

        # Keep the source with the better reliability score.
        if source.reliability_score > existing.reliability_score:
            by_url[normalized_url] = source
            continue

        # If reliability ties, prefer the more specific priority.
        if (
            source.reliability_score == existing.reliability_score
            and source.priority < existing.priority
        ):
            by_url[normalized_url] = source

    return list(by_url.values())


# ============================================================
# SOURCE TYPE HELPERS
# ============================================================


def is_primary_source(source_type: FinancialSourceType) -> bool:
    """Return True for audited/regulatory primary documents."""

    return source_type in {
        FinancialSourceType.ANNUAL_REPORT,
        FinancialSourceType.REGULATORY_FILING,
    }


def is_company_published(source_type: FinancialSourceType) -> bool:
    """Return True for official company-originated sources."""

    return source_type in {
        FinancialSourceType.ANNUAL_REPORT,
        FinancialSourceType.QUARTERLY_RESULTS,
        FinancialSourceType.HALF_YEAR_RESULTS,
        FinancialSourceType.REGULATORY_FILING,
        FinancialSourceType.INVESTOR_PRESENTATION,
        FinancialSourceType.EARNINGS_RELEASE,
        FinancialSourceType.COMPANY_FINANCIAL_PAGE,
        FinancialSourceType.PRESS_RELEASE,
    }


def get_source_reliability(
    source_type: FinancialSourceType,
) -> float:
    """Return reliability score for a source type."""

    return SOURCE_RELIABILITY.get(source_type, 0.50)


# ============================================================
# PUBLIC EXPORTS
# ============================================================


__all__ = [
    "FinancialSourceType",
    "FinancialSourceRef",
    "SOURCE_RELIABILITY",
    "SOURCE_PRIORITY",
    "classify_financial_source",
    "validate_source_ref",
    "rank_sources",
    "deduplicate_sources",
    "is_primary_source",
    "is_company_published",
    "get_source_reliability",
]