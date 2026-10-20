"""
RivalMap Financial Intelligence
Profitability extraction layer.

Extracts:
- EBITDA
- Adjusted EBITDA
- EBIT
- Adjusted EBIT
- Profit Before Tax
- Net Income
- EBITDA Margin
- EBIT Margin
- Net Margin

This module does not scrape websites and does not write to Supabase.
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
class ProfitabilityExtraction:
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
# METRIC PATTERNS
# ============================================================

PROFITABILITY_PATTERNS: tuple[
    tuple[re.Pattern[str], str, FinancialUnit],
    ...
] = (
    (
        re.compile(r"\badjusted\s+ebitda\b", re.IGNORECASE),
        "Adjusted EBITDA",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bunderlying\s+ebitda\b", re.IGNORECASE),
        "Adjusted EBITDA",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bebitda\b", re.IGNORECASE),
        "EBITDA",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\badjusted\s+ebit\b", re.IGNORECASE),
        "Adjusted EBIT",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bunderlying\s+ebit\b", re.IGNORECASE),
        "Adjusted EBIT",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bebit\b", re.IGNORECASE),
        "EBIT",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(
            r"\bprofit\s+before\s+tax\b",
            re.IGNORECASE,
        ),
        "Profit Before Tax",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(
            r"\bearnings\s+before\s+tax\b",
            re.IGNORECASE,
        ),
        "Profit Before Tax",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bpbt\b", re.IGNORECASE),
        "PBT",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bnet\s+income\b", re.IGNORECASE),
        "Net Income",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(r"\bnet\s+profit\b", re.IGNORECASE),
        "Net Income",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(
            r"\bprofit\s+for\s+the\s+year\b",
            re.IGNORECASE,
        ),
        "Net Income",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(
            r"\bprofit\s+attributable\s+to\s+owners\b",
            re.IGNORECASE,
        ),
        "Net Income",
        FinancialUnit.CURRENCY,
    ),
    (
        re.compile(
            r"\badjusted\s+ebitda\s+margin\b",
            re.IGNORECASE,
        ),
        "Adjusted EBITDA Margin",
        FinancialUnit.PERCENT,
    ),
    (
        re.compile(
            r"\bebitda\s+margin\b",
            re.IGNORECASE,
        ),
        "EBITDA Margin",
        FinancialUnit.PERCENT,
    ),
    (
        re.compile(
            r"\badjusted\s+ebit\s+margin\b",
            re.IGNORECASE,
        ),
        "Adjusted EBIT Margin",
        FinancialUnit.PERCENT,
    ),
    (
        re.compile(
            r"\bebit\s+margin\b",
            re.IGNORECASE,
        ),
        "EBIT Margin",
        FinancialUnit.PERCENT,
    ),
    (
        re.compile(
            r"\boperating\s+margin\b",
            re.IGNORECASE,
        ),
        "EBIT Margin",
        FinancialUnit.PERCENT,
    ),
    (
        re.compile(
            r"\bnet\s+profit\s+margin\b",
            re.IGNORECASE,
        ),
        "Net Margin",
        FinancialUnit.PERCENT,
    ),
    (
        re.compile(
            r"\bnet\s+margin\b",
            re.IGNORECASE,
        ),
        "Net Margin",
        FinancialUnit.PERCENT,
    ),
)


# ============================================================
# NUMBER / PERIOD HELPERS
# ============================================================

YEAR_PATTERN = re.compile(r"\b(20\d{2})\b")

FY_PATTERN = re.compile(
    r"\bFY\s*(20\d{2})\b",
    re.IGNORECASE,
)

QUARTER_PATTERN = re.compile(
    r"\bQ([1-4])\b",
    re.IGNORECASE,
)

HALF_YEAR_PATTERN = re.compile(
    r"\bH([12])\b",
    re.IGNORECASE,
)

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

NUMBER_PATTERN = re.compile(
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
        k
    )?
    """,
    re.IGNORECASE | re.VERBOSE,
)


# ============================================================
# DETECTION
# ============================================================

def detect_currency(text: str) -> Optional[str]:
    for pattern, currency in CURRENCY_PATTERNS:
        if pattern.search(text):
            return currency
    return None


def detect_period(
    text: str,
) -> tuple[Optional[int], Optional[str], Optional[str]]:

    quarter = QUARTER_PATTERN.search(text)

    if quarter:
        years = YEAR_PATTERN.findall(text)

        return (
            int(years[-1]) if years else None,
            f"Q{quarter.group(1)}",
            "quarterly",
        )

    half = HALF_YEAR_PATTERN.search(text)

    if half:
        years = YEAR_PATTERN.findall(text)

        return (
            int(years[-1]) if years else None,
            f"H{half.group(1)}",
            "half_year",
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


def find_profitability_metric(
    text: str,
) -> Optional[tuple[str, FinancialUnit]]:

    # Longest/more specific expressions first.
    for pattern, metric, unit in PROFITABILITY_PATTERNS:
        if pattern.search(text):
            return metric, unit

    return None


# ============================================================
# NUMBER EXTRACTION
# ============================================================

def extract_number_with_context(
    text: str,
) -> Optional[str]:

    match = NUMBER_PATTERN.search(text)

    if not match:
        return None

    value = match.group("value")
    scale = match.group("scale")

    if scale:
        return f"{value} {scale}"

    return value


def extract_percentage(
    text: str,
) -> Optional[str]:

    match = re.search(
        r"[-+]?\d+(?:\.\d+)?\s*%",
        text,
    )

    if not match:
        return None

    return match.group(0)


# ============================================================
# SINGLE LINE EXTRACTION
# ============================================================

def extract_profitability_from_line(
    line: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> Optional[ProfitabilityExtraction]:

    if not line or not line.strip():
        return None

    cleaned = " ".join(line.split())

    detected = find_profitability_metric(cleaned)

    if detected is None:
        return None

    metric, unit = detected

    if unit == FinancialUnit.PERCENT:
        value = extract_percentage(cleaned)
    else:
        value = extract_number_with_context(cleaned)

    if value is None:
        return None

    currency = detect_currency(cleaned)

    fiscal_year, fiscal_period, period_type = detect_period(
        cleaned
    )

    confidence = 0.84

    if currency or unit == FinancialUnit.PERCENT:
        confidence += 0.05

    if fiscal_year:
        confidence += 0.05

    confidence = min(confidence, 0.99)

    return ProfitabilityExtraction(
        metric=metric,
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
            "unit": unit.value,
        },
    )


# ============================================================
# TABLE ROW EXTRACTION
# ============================================================

def is_period_only_cell(
    cell: str,
) -> bool:

    cleaned = " ".join(cell.split())

    if re.fullmatch(
        r"FY\s*20\d{2}",
        cleaned,
        re.IGNORECASE,
    ):
        return True

    if re.fullmatch(
        r"20\d{2}",
        cleaned,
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

    return False


def extract_profitability_from_row(
    row: Iterable[Any],
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> list[ProfitabilityExtraction]:

    cells = [
        str(cell).strip()
        for cell in row
        if cell is not None
    ]

    if not cells:
        return []

    joined = " | ".join(cells)

    detected = find_profitability_metric(joined)

    if detected is None:
        return []

    metric, unit = detected

    fiscal_year, fiscal_period, period_type = detect_period(
        joined
    )

    row_currency = detect_currency(joined)

    results: list[ProfitabilityExtraction] = []

    for index, cell in enumerate(cells):

        if index == 0:
            continue

        if is_period_only_cell(cell):
            continue

        if unit == FinancialUnit.PERCENT:
            number = extract_percentage(cell)
        else:
            number = extract_number_with_context(cell)

        if number is None:
            continue

        if not row_currency and unit == FinancialUnit.CURRENCY:
            cell_currency = detect_currency(cell)

            if cell_currency is None:
                continue

            currency = cell_currency
        else:
            currency = row_currency

        results.append(
            ProfitabilityExtraction(
                metric=metric,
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
                    "unit": unit.value,
                },
            )
        )

    return results


# ============================================================
# RAW TEXT EXTRACTION
# ============================================================

def extract_profitability_from_text(
    text: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> list[ProfitabilityExtraction]:

    if not text:
        return []

    results: list[ProfitabilityExtraction] = []

    for line in text.splitlines():

        extraction = extract_profitability_from_line(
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

def normalize_profitability_extraction(
    extraction: ProfitabilityExtraction,
    *,
    competitor_id: str,
) -> NormalizedFinancialFact:

    unit = (
        FinancialUnit.PERCENT
        if "Margin" in extraction.metric
        else FinancialUnit.CURRENCY
    )

    return normalize_financial_fact(
        competitor_id=competitor_id,
        metric=extraction.metric,
        value=extraction.value,
        unit=unit,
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


def normalize_profitability_extractions(
    extractions: Iterable[ProfitabilityExtraction],
    *,
    competitor_id: str,
) -> list[NormalizedFinancialFact]:

    return [
        normalize_profitability_extraction(
            extraction,
            competitor_id=competitor_id,
        )
        for extraction in extractions
    ]


# ============================================================
# DEDUPLICATION
# ============================================================

def deduplicate_profitability_extractions(
    extractions: Iterable[ProfitabilityExtraction],
) -> list[ProfitabilityExtraction]:

    seen: set[tuple[Any, ...]] = set()

    results: list[ProfitabilityExtraction] = []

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
# CONVENIENCE
# ============================================================

def extract_and_normalize_profitability(
    text: str,
    *,
    competitor_id: str,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
) -> list[NormalizedFinancialFact]:

    extractions = extract_profitability_from_text(
        text,
        source_id=source_id,
        source_page=source_page,
        source_section=source_section,
        segment_name=segment_name,
        geographic_region=geographic_region,
    )

    extractions = deduplicate_profitability_extractions(
        extractions
    )

    return normalize_profitability_extractions(
        extractions,
        competitor_id=competitor_id,
    )


__all__ = [
    "ProfitabilityExtraction",
    "detect_currency",
    "detect_period",
    "find_profitability_metric",
    "extract_number_with_context",
    "extract_percentage",
    "extract_profitability_from_line",
    "extract_profitability_from_row",
    "extract_profitability_from_text",
    "normalize_profitability_extraction",
    "normalize_profitability_extractions",
    "deduplicate_profitability_extractions",
    "extract_and_normalize_profitability",
]