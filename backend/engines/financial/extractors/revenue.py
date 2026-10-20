"""
RivalMap Financial Intelligence
Revenue extraction layer.

Responsibilities:
- Extract revenue from raw text and table-like rows
- Recognize common revenue labels
- Recognize currency and scale
- Recognize annual / quarterly periods
- Produce normalized financial facts

This module does NOT scrape websites and does NOT write to Supabase.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Iterable, Optional

from normalization.financial import (
    FinancialUnit,
    NormalizedFinancialFact,
    normalize_financial_fact,
)


# ============================================================
# DATA STRUCTURES
# ============================================================

@dataclass(slots=True)
class RevenueExtraction:
    metric: str
    value: Any

    currency: Optional[str] = None

    fiscal_year: Optional[int] = None
    fiscal_period: Optional[str] = None
    period_type: Optional[str] = None

    segment_name: Optional[str] = None
    geographic_region: Optional[str] = None

    source_page: Optional[int] = None
    source_section: Optional[str] = None

    source_id: Optional[str] = None

    extraction_method: str = "text_parser"

    confidence_score: Optional[float] = None

    metadata: dict[str, Any] = field(default_factory=dict)


# ============================================================
# REVENUE LABELS
# ============================================================

REVENUE_LABEL_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\btotal\s+revenue\b", re.IGNORECASE),
    re.compile(r"\bnet\s+revenue\b", re.IGNORECASE),
    re.compile(r"\bnet\s+sales\b", re.IGNORECASE),
    re.compile(r"\btotal\s+sales\b", re.IGNORECASE),
    re.compile(r"\brevenue\b", re.IGNORECASE),
    re.compile(r"\bsales\b", re.IGNORECASE),
    re.compile(r"\bturnover\b", re.IGNORECASE),
)


# ============================================================
# PERIOD PATTERNS
# ============================================================

FY_PATTERN = re.compile(
    r"\bFY\s*([12]\d{3})\b",
    re.IGNORECASE,
)

YEAR_PATTERN = re.compile(
    r"\b(20\d{2})\b",
)

QUARTER_PATTERN = re.compile(
    r"\bQ([1-4])\b",
    re.IGNORECASE,
)

HALF_YEAR_PATTERN = re.compile(
    r"\bH([12])\b",
    re.IGNORECASE,
)

NINE_MONTH_PATTERN = re.compile(
    r"\b(?:9|nine)\s*[- ]?months?\b",
    re.IGNORECASE,
)


# ============================================================
# CURRENCY DETECTION
# ============================================================

CURRENCY_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bCHF\b", re.IGNORECASE), "CHF"),
    (re.compile(r"\bEUR\b", re.IGNORECASE), "EUR"),
    (re.compile(r"\bGBP\b", re.IGNORECASE), "GBP"),
    (re.compile(r"\bUSD\b", re.IGNORECASE), "USD"),
    (re.compile(r"\bINR\b", re.IGNORECASE), "INR"),
    (re.compile(r"\bJPY\b", re.IGNORECASE), "JPY"),
    (re.compile(r"\bCNY\b", re.IGNORECASE), "CNY"),
    (re.compile(r"\bRMB\b", re.IGNORECASE), "CNY"),
    (re.compile(r"€"), "EUR"),
    (re.compile(r"£"), "GBP"),
    (re.compile(r"\$"), "USD"),
    (re.compile(r"₹"), "INR"),
)


def detect_currency(text: str) -> Optional[str]:
    """Detect currency from surrounding text."""

    for pattern, currency in CURRENCY_PATTERNS:
        if pattern.search(text):
            return currency

    return None


# ============================================================
# PERIOD DETECTION
# ============================================================

def detect_period(
    text: str,
) -> tuple[
    Optional[int],
    Optional[str],
    Optional[str],
]:
    """
    Return:
        fiscal_year
        fiscal_period
        period_type
    """

    quarter = QUARTER_PATTERN.search(text)

    if quarter:
        year_match = YEAR_PATTERN.search(text)

        year = (
            int(year_match.group(1))
            if year_match
            else None
        )

        return (
            year,
            f"Q{quarter.group(1)}",
            "quarterly",
        )

    half = HALF_YEAR_PATTERN.search(text)

    if half:
        year_match = YEAR_PATTERN.search(text)

        year = (
            int(year_match.group(1))
            if year_match
            else None
        )

        return (
            year,
            f"H{half.group(1)}",
            "half_year",
        )

    if NINE_MONTH_PATTERN.search(text):
        year_match = YEAR_PATTERN.search(text)

        year = (
            int(year_match.group(1))
            if year_match
            else None
        )

        return (
            year,
            "9M",
            "nine_month",
        )

    fy = FY_PATTERN.search(text)

    if fy:
        return (
            int(fy.group(1)),
            "FY",
            "annual",
        )

    years = YEAR_PATTERN.findall(text)

    if years:
        return (
            int(years[-1]),
            "FY",
            "annual",
        )

    return None, None, None


# ============================================================
# REVENUE LABEL DETECTION
# ============================================================

def is_revenue_label(text: str) -> bool:
    """Return True if the text contains a revenue label."""

    return any(
        pattern.search(text)
        for pattern in REVENUE_LABEL_PATTERNS
    )


def find_revenue_label(
    text: str,
) -> Optional[str]:
    """Return the matched revenue label."""

    for pattern in REVENUE_LABEL_PATTERNS:
        match = pattern.search(text)

        if match:
            return match.group(0)

    return None


# ============================================================
# FINANCIAL NUMBER EXTRACTION
# ============================================================

FINANCIAL_NUMBER_PATTERN = re.compile(
    r"""
    (?P<value>
        \(?\s*
        [-+]?
        (?:
            \d{1,3}(?:,\d{3})+(?:\.\d+)?
            |
            \d+(?:\.\d+)?
        )
        \s*\)?
    )
    \s*
    (?P<scale>
        trillion|
        trillions|
        billion|
        billions|
        million|
        millions|
        thousand|
        thousands|
        tn|
        bn|
        mn|
        k|
        m|
        b|
        t
    )?
    """,
    re.IGNORECASE | re.VERBOSE,
)


def extract_number_with_context(
    text: str,
) -> Optional[str]:
    """
    Extract the first plausible financial number while retaining
    scale information.

    Examples:
        CHF 6.622 billion -> "6.622 billion"
        EUR 3,600 million -> "3,600 million"
        1.25bn -> "1.25 bn"
    """

    match = FINANCIAL_NUMBER_PATTERN.search(text)

    if not match:
        return None

    value = match.group("value")
    scale = match.group("scale")

    if scale:
        return f"{value} {scale}"

    return value


# ============================================================
# PERIOD-ONLY CELL DETECTION
# ============================================================

def is_period_only_cell(
    cell: str,
) -> bool:
    """
    Detect cells that contain only a period/year and therefore
    must never be interpreted as a financial amount.

    Examples:
        FY2024
        2024
        Q1
        Q1 FY2024
        H1 FY2025
    """

    cleaned = " ".join(cell.strip().split())

    if not cleaned:
        return True

    if re.fullmatch(
        r"FY\s*20\d{2}",
        cleaned,
        re.IGNORECASE,
    ):
        return True

    if re.fullmatch(
        r"20\d{2}",
        cleaned,
        re.IGNORECASE,
    ):
        return True

    if re.fullmatch(
        r"Q[1-4](?:\s*FY\s*20\d{2})?",
        cleaned,
        re.IGNORECASE,
    ):
        return True

    if re.fullmatch(
        r"H[12](?:\s*FY\s*20\d{2})?",
        cleaned,
        re.IGNORECASE,
    ):
        return True

    if re.fullmatch(
        r"(?:9|nine)\s*[- ]?months?(?:\s*FY\s*20\d{2})?",
        cleaned,
        re.IGNORECASE,
    ):
        return True

    return False


# ============================================================
# SINGLE LINE EXTRACTION
# ============================================================

def extract_revenue_from_line(
    line: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> Optional[RevenueExtraction]:
    """
    Extract revenue from one text line.
    """

    if not line or not line.strip():
        return None

    cleaned = " ".join(line.split())

    label = find_revenue_label(cleaned)

    if not label:
        return None

    value = extract_number_with_context(cleaned)

    if value is None:
        return None

    currency = detect_currency(cleaned)

    fiscal_year, fiscal_period, period_type = detect_period(
        cleaned
    )

    confidence = 0.85

    if currency:
        confidence += 0.05

    if fiscal_year:
        confidence += 0.05

    if "total revenue" in cleaned.lower():
        confidence += 0.03

    confidence = min(confidence, 0.99)

    return RevenueExtraction(
        metric=label,
        value=value,
        currency=currency,
        fiscal_year=fiscal_year,
        fiscal_period=fiscal_period,
        period_type=period_type,
        segment_name=segment_name,
        geographic_region=geographic_region,
        source_page=source_page,
        source_section=source_section,
        source_id=source_id,
        extraction_method="text_parser",
        confidence_score=confidence,
        metadata={
            "raw_line": line,
        },
    )


# ============================================================
# TABLE ROW EXTRACTION
# ============================================================

def extract_revenue_from_row(
    row: Iterable[Any],
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> list[RevenueExtraction]:
    """
    Extract revenue values from a table row.

    Example:

        [
            "Revenue",
            "FY2024",
            "EUR 3,600 million"
        ]

    Result:

        only "EUR 3,600 million" is extracted.
    """

    cells = [
        str(cell).strip()
        for cell in row
        if cell is not None
    ]

    if not cells:
        return []

    joined = " | ".join(cells)

    if not is_revenue_label(joined):
        return []

    label = find_revenue_label(joined)

    if not label:
        return []

    # Period metadata should come from the entire row.
    fiscal_year, fiscal_period, period_type = detect_period(
        joined
    )

    row_currency = detect_currency(joined)

    results: list[RevenueExtraction] = []

    for index, cell in enumerate(cells):

        # The first cell is usually the metric label.
        if index == 0:
            continue

        # Never interpret period/year cells as revenue.
        if is_period_only_cell(cell):
            continue

        number = extract_number_with_context(cell)

        if number is None:
            continue

        # A standalone plain year should never be revenue.
        if re.fullmatch(
            r"20\d{2}",
            cell.strip(),
        ):
            continue

        currency = detect_currency(cell) or row_currency

        # Monetary data should either have a currency in the cell
        # or somewhere else in the row. This avoids turning arbitrary
        # numeric columns into revenue.
        if currency is None:
            continue

        results.append(
            RevenueExtraction(
                metric=label,
                value=number,
                currency=currency,
                fiscal_year=fiscal_year,
                fiscal_period=fiscal_period,
                period_type=period_type,
                segment_name=segment_name,
                geographic_region=geographic_region,
                source_page=source_page,
                source_section=source_section,
                source_id=source_id,
                extraction_method="table_parser",
                confidence_score=0.90,
                metadata={
                    "raw_row": cells,
                    "cell_index": index,
                },
            )
        )

    return results


# ============================================================
# RAW TEXT EXTRACTION
# ============================================================

def extract_revenues_from_text(
    text: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> list[RevenueExtraction]:
    """
    Extract revenue candidates from arbitrary text.
    """

    if not text:
        return []

    results: list[RevenueExtraction] = []

    for line in text.splitlines():

        extraction = extract_revenue_from_line(
            line,
            source_id=source_id,
            source_page=source_page,
            source_section=source_section,
            segment_name=segment_name,
            geographic_region=geographic_region,
        )

        if extraction:
            results.append(extraction)

    return results


# ============================================================
# NORMALIZATION
# ============================================================

def normalize_revenue_extraction(
    extraction: RevenueExtraction,
    *,
    competitor_id: str,
) -> NormalizedFinancialFact:
    """Convert an extraction into a canonical financial fact."""

    return normalize_financial_fact(
        competitor_id=competitor_id,
        metric=extraction.metric,
        value=extraction.value,
        unit=FinancialUnit.CURRENCY,
        currency=extraction.currency,
        fiscal_year=extraction.fiscal_year,
        fiscal_period=extraction.fiscal_period,
        period_type=extraction.period_type,
        source_id=extraction.source_id,
        source_page=extraction.source_page,
        source_section=extraction.source_section,
        segment_name=extraction.segment_name,
        geographic_region=extraction.geographic_region,
        extraction_method=extraction.extraction_method,
        confidence_score=extraction.confidence_score,
        metadata=extraction.metadata,
    )


def normalize_revenue_extractions(
    extractions: Iterable[RevenueExtraction],
    *,
    competitor_id: str,
) -> list[NormalizedFinancialFact]:
    """Normalize multiple revenue extractions."""

    return [
        normalize_revenue_extraction(
            extraction,
            competitor_id=competitor_id,
        )
        for extraction in extractions
    ]


# ============================================================
# DEDUPLICATION
# ============================================================

def deduplicate_revenue_extractions(
    extractions: Iterable[RevenueExtraction],
) -> list[RevenueExtraction]:
    """Remove exact duplicate extractions."""

    seen: set[tuple[Any, ...]] = set()
    results: list[RevenueExtraction] = []

    for extraction in extractions:

        key = (
            extraction.metric.lower(),
            str(extraction.value),
            extraction.currency,
            extraction.fiscal_year,
            extraction.fiscal_period,
            extraction.segment_name,
            extraction.geographic_region,
            extraction.source_id,
            extraction.source_page,
        )

        if key in seen:
            continue

        seen.add(key)
        results.append(extraction)

    return results


# ============================================================
# CONVENIENCE FUNCTION
# ============================================================

def extract_and_normalize_revenues(
    text: str,
    *,
    competitor_id: str,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> list[NormalizedFinancialFact]:
    """Extract, deduplicate and normalize revenue facts."""

    extractions = extract_revenues_from_text(
        text,
        source_id=source_id,
        source_page=source_page,
        source_section=source_section,
        segment_name=segment_name,
        geographic_region=geographic_region,
    )

    extractions = deduplicate_revenue_extractions(
        extractions
    )

    return normalize_revenue_extractions(
        extractions,
        competitor_id=competitor_id,
    )


# ============================================================
# EXPORTS
# ============================================================

__all__ = [
    "RevenueExtraction",
    "detect_currency",
    "detect_period",
    "is_revenue_label",
    "find_revenue_label",
    "extract_number_with_context",
    "is_period_only_cell",
    "extract_revenue_from_line",
    "extract_revenue_from_row",
    "extract_revenues_from_text",
    "normalize_revenue_extraction",
    "normalize_revenue_extractions",
    "deduplicate_revenue_extractions",
    "extract_and_normalize_revenues",
]