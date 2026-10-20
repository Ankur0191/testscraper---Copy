"""
RivalMap Financial Intelligence
Segment extraction layer.

Extracts company-reported:
- Business segments
- Geographic segments
- Segment revenue
- Segment growth
- Organic growth
- Operating profit
- Operating margin

Also prepares TIC comparability metadata.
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
class SegmentExtraction:
    segment_name: str
    segment_type: str

    metric: str
    value: Any

    currency: Optional[str] = None

    revenue_growth: Optional[Any] = None
    organic_growth: Optional[Any] = None
    operating_profit: Optional[Any] = None
    operating_margin: Optional[Any] = None

    comparable_tic_category: Optional[str] = None

    fiscal_year: Optional[int] = None
    fiscal_period: Optional[str] = None
    period_type: Optional[str] = None

    source_id: Optional[str] = None
    source_page: Optional[int] = None
    source_section: Optional[str] = None

    extraction_method: str = "table_parser"

    confidence_score: Optional[float] = None

    geographic_region: Optional[str] = None

    metadata: dict[str, Any] = field(default_factory=dict)


# ============================================================
# TIC CLASSIFICATION
# ============================================================

TIC_CATEGORY_PATTERNS: tuple[
    tuple[re.Pattern[str], str],
    ...
] = (
    (
        re.compile(r"\btesting\b", re.IGNORECASE),
        "Testing",
    ),
    (
        re.compile(r"\binspection\b", re.IGNORECASE),
        "Inspection",
    ),
    (
        re.compile(r"\bcertification\b", re.IGNORECASE),
        "Certification",
    ),
    (
        re.compile(
            r"\bverification\b",
            re.IGNORECASE,
        ),
        "Verification",
    ),
    (
        re.compile(
            r"\bquality\s+assurance\b",
            re.IGNORECASE,
        ),
        "Testing & Inspection",
    ),
    (
        re.compile(
            r"\benvironmental\b",
            re.IGNORECASE,
        ),
        "Environmental TIC",
    ),
    (
        re.compile(
            r"\blaborator(?:y|ies)\b",
            re.IGNORECASE,
        ),
        "Laboratory Testing",
    ),
)


def classify_tic_category(
    segment_name: str,
) -> Optional[str]:
    """
    Conservative TIC classification.

    Returns None when the segment cannot be confidently classified.
    """

    for pattern, category in TIC_CATEGORY_PATTERNS:
        if pattern.search(segment_name):
            return category

    return None


# ============================================================
# PERIOD / CURRENCY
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

CURRENCY_PATTERNS: tuple[
    tuple[re.Pattern[str], str],
    ...
] = (
    (re.compile(r"\bCHF\b", re.IGNORECASE), "CHF"),
    (re.compile(r"\bEUR\b", re.IGNORECASE), "EUR"),
    (re.compile(r"\bGBP\b", re.IGNORECASE), "GBP"),
    (re.compile(r"\bUSD\b", re.IGNORECASE), "USD"),
    (re.compile(r"\bINR\b", re.IGNORECASE), "INR"),
    (re.compile(r"€"), "EUR"),
    (re.compile(r"£"), "GBP"),
    (re.compile(r"\$"), "USD"),
    (re.compile(r"₹"), "INR"),
)


def detect_currency(
    text: str,
) -> Optional[str]:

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
# NUMBER EXTRACTION
# ============================================================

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


def extract_number(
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
# SEGMENT NAME DETECTION
# ============================================================

def clean_segment_name(
    value: str,
) -> str:

    value = value.strip()

    value = re.sub(
        r"\s+",
        " ",
        value,
    )

    return value.strip(" |:-")


def detect_segment_type(
    segment_name: str,
) -> str:

    geographic_terms = (
        "europe",
        "asia",
        "asia pacific",
        "north america",
        "south america",
        "latin america",
        "middle east",
        "africa",
        "americas",
        "global",
    )

    lowered = segment_name.lower()

    if any(term in lowered for term in geographic_terms):
        return "geographic"

    return "business"


# ============================================================
# TABLE ROW EXTRACTION
# ============================================================

def extract_segment_from_row(
    row: Iterable[Any],
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
) -> list[SegmentExtraction]:
    """
    Expected examples:

        [
            "Testing",
            "Revenue",
            "CHF 1.2 billion",
            "2025"
        ]

    or:

        [
            "Europe",
            "Revenue",
            "EUR 800 million",
            "2025"
        ]
    """

    cells = [
        str(cell).strip()
        for cell in row
        if cell is not None
    ]

    if len(cells) < 2:
        return []

    segment_name = clean_segment_name(cells[0])

    if not segment_name:
        return []

    joined = " | ".join(cells)

    fiscal_year, fiscal_period, period_type = detect_period(
        joined
    )

    currency = detect_currency(joined)

    segment_type = detect_segment_type(
        segment_name
    )

    tic_category = classify_tic_category(
        segment_name
    )

    results: list[SegmentExtraction] = []

    metric_map = (
        (
            "revenue",
            (
                re.compile(
                    r"\brevenue\b",
                    re.IGNORECASE,
                ),
                True,
            ),
        ),
        (
            "revenue_growth",
            (
                re.compile(
                    r"\brevenue\s+growth\b|\bsales\s+growth\b",
                    re.IGNORECASE,
                ),
                False,
            ),
        ),
        (
            "organic_growth",
            (
                re.compile(
                    r"\borganic\s+growth\b",
                    re.IGNORECASE,
                ),
                False,
            ),
        ),
        (
            "operating_profit",
            (
                re.compile(
                    r"\boperating\s+profit\b|\bebit\b",
                    re.IGNORECASE,
                ),
                True,
            ),
        ),
        (
            "operating_margin",
            (
                re.compile(
                    r"\boperating\s+margin\b|\bebit\s+margin\b",
                    re.IGNORECASE,
                ),
                False,
            ),
        ),
    )

    for index, cell in enumerate(cells[1:], start=1):

        if re.fullmatch(
            r"FY\s*20\d{2}|20\d{2}",
            cell,
            re.IGNORECASE,
        ):
            continue

        for metric_code, (pattern, monetary) in metric_map:

            if not pattern.search(
                " | ".join(cells[: index + 1])
            ):
                continue

            if metric_code in {
                "revenue_growth",
                "organic_growth",
                "operating_margin",
            }:
                value = extract_percentage(cell)
            else:
                value = extract_number(cell)

            if value is None:
                continue

            if monetary and not currency:
                continue

            results.append(
                SegmentExtraction(
                    segment_name=segment_name,
                    segment_type=segment_type,
                    metric=metric_code,
                    value=value,
                    currency=currency,
                    fiscal_year=fiscal_year,
                    fiscal_period=fiscal_period,
                    period_type=period_type,
                    comparable_tic_category=tic_category,
                    source_id=source_id,
                    source_page=source_page,
                    source_section=source_section,
                    confidence_score=0.85,
                    metadata={
                        "raw_row": cells,
                        "cell_index": index,
                    },
                )
            )

            break

    return results


# ============================================================
# TEXT EXTRACTION
# ============================================================

def extract_segments_from_text(
    text: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
) -> list[SegmentExtraction]:
    """
    Best-effort extraction from simple text.

    Segment extraction is intentionally more conservative than
    revenue extraction because document tables are usually required
    for reliable segment attribution.
    """

    if not text:
        return []

    results: list[SegmentExtraction] = []

    for line in text.splitlines():

        parts = [
            part.strip()
            for part in line.split("|")
            if part.strip()
        ]

        if len(parts) < 2:
            continue

        row_results = extract_segment_from_row(
            parts,
            source_id=source_id,
            source_page=source_page,
            source_section=source_section,
        )

        results.extend(row_results)

    return results


# ============================================================
# NORMALIZATION
# ============================================================

def normalize_segment_extraction(
    extraction: SegmentExtraction,
    *,
    competitor_id: str,
) -> NormalizedFinancialFact:

    percentage_metrics = {
        "revenue_growth",
        "organic_growth",
        "operating_margin",
    }

    unit = (
        FinancialUnit.PERCENT
        if extraction.metric in percentage_metrics
        else FinancialUnit.CURRENCY
    )

    metric_mapping = {
        "revenue": "Revenue",
        "revenue_growth": "Revenue Growth",
        "organic_growth": "Organic Growth",
        "operating_profit": "EBIT",
        "operating_margin": "EBIT Margin",
    }

    metric_name = metric_mapping.get(
        extraction.metric,
        extraction.metric,
    )

    metadata = dict(
        extraction.metadata
    )

    metadata["segment_type"] = (
        extraction.segment_type
    )

    metadata["comparable_tic_category"] = (
        extraction.comparable_tic_category
    )

    return normalize_financial_fact(
        competitor_id=competitor_id,
        metric=metric_name,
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
        geographic_region=(
            extraction.geographic_region
            if extraction.segment_type == "geographic"
            else None
        ),
        extraction_method=extraction.extraction_method,
        confidence_score=extraction.confidence_score,
        metadata=metadata,
    )


def normalize_segment_extractions(
    extractions: Iterable[SegmentExtraction],
    *,
    competitor_id: str,
) -> list[NormalizedFinancialFact]:

    return [
        normalize_segment_extraction(
            extraction,
            competitor_id=competitor_id,
        )
        for extraction in extractions
    ]


# ============================================================
# DEDUPLICATION
# ============================================================

def deduplicate_segment_extractions(
    extractions: Iterable[SegmentExtraction],
) -> list[SegmentExtraction]:

    seen: set[tuple[Any, ...]] = set()

    results: list[SegmentExtraction] = []

    for extraction in extractions:

        key = (
            extraction.segment_name,
            extraction.metric,
            str(extraction.value),
            extraction.currency,
            extraction.fiscal_year,
            extraction.fiscal_period,
            extraction.source_id,
            extraction.source_page,
        )

        if key in seen:
            continue

        seen.add(key)
        results.append(extraction)

    return results


__all__ = [
    "SegmentExtraction",
    "classify_tic_category",
    "detect_currency",
    "detect_period",
    "extract_number",
    "extract_percentage",
    "detect_segment_type",
    "extract_segment_from_row",
    "extract_segments_from_text",
    "normalize_segment_extraction",
    "normalize_segment_extractions",
    "deduplicate_segment_extractions",
]