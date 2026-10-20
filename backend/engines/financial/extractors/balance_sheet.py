"""
RivalMap Financial Intelligence
Balance sheet extraction layer.

Extracts:
- Cash
- Total debt
- Net debt
- Total assets
- Total liabilities
- Equity

Balance-sheet facts are point-in-time values.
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
# DATA STRUCTURE
# ============================================================

@dataclass(slots=True)
class BalanceSheetExtraction:
    metric: str
    value: Any

    currency: Optional[str] = None

    fiscal_year: Optional[int] = None
    fiscal_period: Optional[str] = None
    period_type: str = "point_in_time"

    source_id: Optional[str] = None
    source_page: Optional[int] = None
    source_section: Optional[str] = None

    extraction_method: str = "table_parser"

    confidence_score: Optional[float] = None

    metadata: dict[str, Any] = field(default_factory=dict)


# ============================================================
# METRIC PATTERNS
# ============================================================

BALANCE_SHEET_PATTERNS: tuple[
    tuple[re.Pattern[str], str],
    ...
] = (
    (
        re.compile(
            r"\bcash\s+and\s+cash\s+equivalents\b",
            re.IGNORECASE,
        ),
        "Cash",
    ),
    (
        re.compile(
            r"\bcash\s*&\s*cash\s+equivalents\b",
            re.IGNORECASE,
        ),
        "Cash",
    ),
    (
        re.compile(r"\bnet\s+debt\b", re.IGNORECASE),
        "Net Debt",
    ),
    (
        re.compile(r"\btotal\s+debt\b", re.IGNORECASE),
        "Total Debt",
    ),
    (
        re.compile(r"\bborrowings\b", re.IGNORECASE),
        "Total Debt",
    ),
    (
        re.compile(r"\bcash\b", re.IGNORECASE),
        "Cash",
    ),
    (
        re.compile(r"\btotal\s+assets\b", re.IGNORECASE),
        "Total Assets",
    ),
    (
        re.compile(
            r"\btotal\s+liabilities\b",
            re.IGNORECASE,
        ),
        "Total Liabilities",
    ),
    (
        re.compile(
            r"\bshareholders['’]?\s+equity\b",
            re.IGNORECASE,
        ),
        "Equity",
    ),
    (
        re.compile(r"\btotal\s+equity\b", re.IGNORECASE),
        "Equity",
    ),
)


# ============================================================
# PERIOD / CURRENCY
# ============================================================

YEAR_PATTERN = re.compile(
    r"\b(20\d{2})\b"
)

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

CURRENCY_PATTERNS: tuple[
    tuple[re.Pattern[str], str],
    ...
] = (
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


def detect_currency(
    text: str,
) -> Optional[str]:

    for pattern, currency in CURRENCY_PATTERNS:
        if pattern.search(text):
            return currency

    return None


def detect_period(
    text: str,
) -> tuple[Optional[int], Optional[str]]:
    """
    Detect the reporting year/period.

    Priority:
        Qx
        Hx
        FYxxxx
        plain xxxx
    """

    quarter = QUARTER_PATTERN.search(text)

    if quarter:
        years = YEAR_PATTERN.findall(text)

        return (
            int(years[-1]) if years else None,
            f"Q{quarter.group(1)}",
        )

    half = HALF_YEAR_PATTERN.search(text)

    if half:
        years = YEAR_PATTERN.findall(text)

        return (
            int(years[-1]) if years else None,
            f"H{half.group(1)}",
        )

    fy = FY_PATTERN.search(text)

    if fy:
        return (
            int(fy.group(1)),
            "FY",
        )

    years = YEAR_PATTERN.findall(text)

    if years:
        return (
            int(years[-1]),
            "FY",
        )

    return None, None


def find_balance_sheet_metric(
    text: str,
) -> Optional[str]:

    # More specific patterns should win before generic "Cash".
    for pattern, metric in BALANCE_SHEET_PATTERNS:
        if pattern.search(text):
            return metric

    return None


# ============================================================
# NUMBER EXTRACTION
# ============================================================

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


def is_period_only_cell(
    cell: str,
) -> bool:

    cleaned = " ".join(cell.split())

    if re.fullmatch(
        r"20\d{2}",
        cleaned,
    ):
        return True

    if re.fullmatch(
        r"FY\s*20\d{2}",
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

    return False


# ============================================================
# LINE EXTRACTION
# ============================================================

def extract_balance_sheet_from_line(
    line: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
) -> Optional[BalanceSheetExtraction]:

    if not line or not line.strip():
        return None

    cleaned = " ".join(line.split())

    metric = find_balance_sheet_metric(cleaned)

    if not metric:
        return None

    number = extract_number(cleaned)

    if number is None:
        return None

    currency = detect_currency(cleaned)

    if currency is None:
        return None

    fiscal_year, fiscal_period = detect_period(cleaned)

    confidence = 0.86

    if fiscal_year is not None:
        confidence += 0.05

    if fiscal_period is not None:
        confidence += 0.03

    confidence = min(confidence, 0.99)

    return BalanceSheetExtraction(
        metric=metric,
        value=number,
        currency=currency,
        fiscal_year=fiscal_year,
        fiscal_period=fiscal_period,
        period_type="point_in_time",
        source_id=source_id,
        source_page=source_page,
        source_section=source_section,
        extraction_method="text_parser",
        confidence_score=confidence,
        metadata={
            "raw_line": line,
        },
    )


# ============================================================
# TABLE EXTRACTION
# ============================================================

def extract_balance_sheet_from_row(
    row: Iterable[Any],
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
) -> list[BalanceSheetExtraction]:

    cells = [
        str(cell).strip()
        for cell in row
        if cell is not None
    ]

    if not cells:
        return []

    joined = " | ".join(cells)

    metric = find_balance_sheet_metric(joined)

    if not metric:
        return []

    fiscal_year, fiscal_period = detect_period(joined)

    row_currency = detect_currency(joined)

    if row_currency is None:
        return []

    results: list[BalanceSheetExtraction] = []

    for index, cell in enumerate(cells):

        if index == 0:
            continue

        if is_period_only_cell(cell):
            continue

        number = extract_number(cell)

        if number is None:
            continue

        currency = detect_currency(cell) or row_currency

        results.append(
            BalanceSheetExtraction(
                metric=metric,
                value=number,
                currency=currency,
                fiscal_year=fiscal_year,
                fiscal_period=fiscal_period,
                period_type="point_in_time",
                source_id=source_id,
                source_page=source_page,
                source_section=source_section,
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
# TEXT EXTRACTION
# ============================================================

def extract_balance_sheet_from_text(
    text: str,
    *,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
) -> list[BalanceSheetExtraction]:

    if not text:
        return []

    results: list[BalanceSheetExtraction] = []

    for line in text.splitlines():

        extraction = extract_balance_sheet_from_line(
            line,
            source_id=source_id,
            source_page=source_page,
            source_section=source_section,
        )

        if extraction:
            results.append(extraction)

    return results


# ============================================================
# NORMALIZATION
# ============================================================

def normalize_balance_sheet_extraction(
    extraction: BalanceSheetExtraction,
    *,
    competitor_id: str,
) -> NormalizedFinancialFact:

    return normalize_financial_fact(
        competitor_id=competitor_id,
        metric=extraction.metric,
        value=extraction.value,
        unit=FinancialUnit.CURRENCY,
        currency=extraction.currency,
        fiscal_year=extraction.fiscal_year,
        fiscal_period=extraction.fiscal_period,
        period_type="point_in_time",
        source_id=extraction.source_id,
        source_page=extraction.source_page,
        source_section=extraction.source_section,
        extraction_method=extraction.extraction_method,
        confidence_score=extraction.confidence_score,
        metadata=extraction.metadata,
    )


def normalize_balance_sheet_extractions(
    extractions: Iterable[BalanceSheetExtraction],
    *,
    competitor_id: str,
) -> list[NormalizedFinancialFact]:

    return [
        normalize_balance_sheet_extraction(
            extraction,
            competitor_id=competitor_id,
        )
        for extraction in extractions
    ]


# ============================================================
# DEDUPLICATION
# ============================================================

def deduplicate_balance_sheet_extractions(
    extractions: Iterable[BalanceSheetExtraction],
) -> list[BalanceSheetExtraction]:

    seen: set[tuple[Any, ...]] = set()

    results: list[BalanceSheetExtraction] = []

    for extraction in extractions:

        key = (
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


# ============================================================
# CONVENIENCE
# ============================================================

def extract_and_normalize_balance_sheet(
    text: str,
    *,
    competitor_id: str,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
) -> list[NormalizedFinancialFact]:

    extractions = extract_balance_sheet_from_text(
        text,
        source_id=source_id,
        source_page=source_page,
        source_section=source_section,
    )

    extractions = deduplicate_balance_sheet_extractions(
        extractions
    )

    return normalize_balance_sheet_extractions(
        extractions,
        competitor_id=competitor_id,
    )


__all__ = [
    "BalanceSheetExtraction",
    "detect_currency",
    "detect_period",
    "find_balance_sheet_metric",
    "extract_number",
    "is_period_only_cell",
    "extract_balance_sheet_from_line",
    "extract_balance_sheet_from_row",
    "extract_balance_sheet_from_text",
    "normalize_balance_sheet_extraction",
    "normalize_balance_sheet_extractions",
    "deduplicate_balance_sheet_extractions",
    "extract_and_normalize_balance_sheet",
]