"""
RivalMap Financial Intelligence
Canonical financial normalization layer.

Responsibilities:
- Normalize metric names
- Normalize periods
- Normalize numeric values
- Normalize currencies
- Represent extracted financial facts
- Calculate safe derived metrics
- Preserve original source values

This module contains no scraping and no database operations.
"""

from __future__ import annotations

import math
import re
from dataclasses import asdict, dataclass, field
from datetime import date, datetime
from enum import Enum
from typing import Any, Optional


# ============================================================
# ENUMS
# ============================================================


class PeriodType(str, Enum):
    ANNUAL = "annual"
    QUARTERLY = "quarterly"
    HALF_YEAR = "half_year"
    NINE_MONTH = "nine_month"
    TTM = "ttm"
    POINT_IN_TIME = "point_in_time"


class FinancialUnit(str, Enum):
    CURRENCY = "currency"
    PERCENT = "percent"
    COUNT = "count"
    SHARES = "shares"
    RATIO = "ratio"


# ============================================================
# CANONICAL METRIC CODES
# ============================================================


METRIC_ALIASES: dict[str, str] = {
    # Revenue
    "revenue": "revenue",
    "sales": "revenue",
    "net sales": "revenue",
    "net revenue": "revenue",
    "turnover": "revenue",
    "total revenue": "revenue",
    "total sales": "revenue",

    # Growth
    "revenue growth": "revenue_growth",
    "sales growth": "revenue_growth",
    "growth": "revenue_growth",
    "yoy growth": "revenue_growth",
    "year over year growth": "revenue_growth",
    "year-on-year growth": "revenue_growth",
    "organic growth": "organic_growth",
    "organic revenue growth": "organic_growth",
    "organic sales growth": "organic_growth",

    # Profitability
    "ebitda": "ebitda",
    "adjusted ebitda": "adjusted_ebitda",
    "underlying ebitda": "adjusted_ebitda",

    "ebit": "ebit",
    "operating profit": "ebit",
    "operating income": "ebit",
    "operating result": "ebit",

    "adjusted ebit": "adjusted_ebit",

    "profit before tax": "profit_before_tax",
    "pbt": "profit_before_tax",
    "earnings before tax": "profit_before_tax",

    "net income": "net_income",
    "net profit": "net_income",
    "profit for the year": "net_income",
    "profit attributable to owners": "net_income",

    # Margins
    "ebitda margin": "ebitda_margin",
    "operating margin": "ebit_margin",
    "ebit margin": "ebit_margin",
    "net margin": "net_margin",
    "net profit margin": "net_margin",

    # Cash flow
    "operating cash flow": "operating_cash_flow",
    "cash flow from operations": "operating_cash_flow",
    "cash generated from operations": "operating_cash_flow",

    "free cash flow": "free_cash_flow",
    "fcf": "free_cash_flow",

    "capital expenditure": "capex",
    "capital expenditures": "capex",
    "capex": "capex",

    # Balance sheet
    "cash": "cash",
    "cash and cash equivalents": "cash",
    "cash & cash equivalents": "cash",

    "total debt": "total_debt",
    "debt": "total_debt",
    "borrowings": "total_debt",
    "financial debt": "total_debt",

    "net debt": "net_debt",

    "total assets": "total_assets",
    "assets": "total_assets",

    "total liabilities": "total_liabilities",
    "liabilities": "total_liabilities",

    "equity": "equity",
    "shareholders equity": "equity",
    "shareholders' equity": "equity",

    # People / scale
    "employees": "employees",
    "employee count": "employees",
    "number of employees": "employees",
    "headcount": "employees",
}


METRIC_DISPLAY_NAMES: dict[str, str] = {
    "revenue": "Revenue",
    "revenue_growth": "Revenue Growth",
    "organic_growth": "Organic Growth",
    "ebitda": "EBITDA",
    "adjusted_ebitda": "Adjusted EBITDA",
    "ebit": "EBIT",
    "adjusted_ebit": "Adjusted EBIT",
    "profit_before_tax": "Profit Before Tax",
    "net_income": "Net Income",
    "ebitda_margin": "EBITDA Margin",
    "ebit_margin": "EBIT Margin",
    "net_margin": "Net Margin",
    "operating_cash_flow": "Operating Cash Flow",
    "free_cash_flow": "Free Cash Flow",
    "capex": "Capital Expenditure",
    "cash": "Cash",
    "total_debt": "Total Debt",
    "net_debt": "Net Debt",
    "total_assets": "Total Assets",
    "total_liabilities": "Total Liabilities",
    "equity": "Equity",
    "employees": "Employees",
}


# ============================================================
# CURRENCY HELPERS
# ============================================================


CURRENCY_ALIASES: dict[str, str] = {
    "€": "EUR",
    "eur": "EUR",
    "euro": "EUR",
    "euros": "EUR",

    "£": "GBP",
    "gbp": "GBP",
    "pound": "GBP",
    "pounds": "GBP",

    "$": "USD",
    "usd": "USD",
    "us dollar": "USD",
    "us dollars": "USD",

    "chf": "CHF",
    "swiss franc": "CHF",
    "swiss francs": "CHF",

    "inr": "INR",
    "₹": "INR",
    "rs": "INR",
    "rupee": "INR",
    "rupees": "INR",

    "jpy": "JPY",
    "yen": "JPY",

    "cny": "CNY",
    "rmb": "CNY",

    "aud": "AUD",
    "cad": "CAD",
    "sgd": "SGD",
    "sek": "SEK",
    "nok": "NOK",
    "dkk": "DKK",
    "nzd": "NZD",
}


# ============================================================
# DATACLASS
# ============================================================


@dataclass(slots=True)
class NormalizedFinancialFact:
    """
    Canonical representation of one financial fact.

    The original value/text is preserved so normalization never
    destroys source information.
    """

    competitor_id: str

    metric_code: str
    metric_name: str

    value: float
    unit: FinancialUnit

    original_value: Optional[float] = None
    original_value_text: Optional[str] = None
    original_currency: Optional[str] = None

    normalized_value: Optional[float] = None
    normalized_currency: Optional[str] = None

    period_type: PeriodType = PeriodType.ANNUAL

    fiscal_year: Optional[int] = None
    fiscal_period: Optional[str] = None

    period_start: Optional[date] = None
    period_end: Optional[date] = None

    segment_name: Optional[str] = None
    geographic_region: Optional[str] = None

    source_id: Optional[str] = None
    source_page: Optional[int] = None
    source_section: Optional[str] = None

    extraction_method: Optional[str] = None

    validation_status: str = "pending"
    validation_score: Optional[float] = None
    confidence_score: Optional[float] = None

    is_reported: bool = True

    calculation_formula: Optional[str] = None

    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to a Supabase-friendly dictionary."""

        data = asdict(self)

        data["unit"] = self.unit.value
        data["period_type"] = self.period_type.value

        if self.period_start is not None:
            data["period_start"] = self.period_start.isoformat()

        if self.period_end is not None:
            data["period_end"] = self.period_end.isoformat()

        return data


# ============================================================
# STRING NORMALIZATION
# ============================================================


def normalize_text(value: str) -> str:
    """Normalize arbitrary metric/source text."""

    if not value:
        return ""

    value = value.strip().lower()

    value = value.replace("&", "and")

    value = re.sub(r"[\u2010-\u2015]", "-", value)

    value = re.sub(r"\s+", " ", value)

    return value


def normalize_metric_code(metric: str) -> str:
    """
    Convert a source metric label into RivalMap's canonical metric code.
    """

    cleaned = normalize_text(metric)

    if cleaned in METRIC_ALIASES:
        return METRIC_ALIASES[cleaned]

    # Fallback transformation for previously unseen metrics.
    fallback = re.sub(r"[^a-z0-9]+", "_", cleaned).strip("_")

    return fallback or "unknown_metric"


def get_metric_display_name(metric_code: str) -> str:
    """Return a human-readable name for a canonical metric."""

    return METRIC_DISPLAY_NAMES.get(
        metric_code,
        metric_code.replace("_", " ").title(),
    )


# ============================================================
# CURRENCY NORMALIZATION
# ============================================================


def normalize_currency(currency: Optional[str]) -> Optional[str]:
    """Convert currency symbols/names into ISO-style currency codes."""

    if currency is None:
        return None

    cleaned = normalize_text(currency)

    if not cleaned:
        return None

    return CURRENCY_ALIASES.get(cleaned, cleaned.upper())


# ============================================================
# PERIOD NORMALIZATION
# ============================================================


def normalize_period_type(
    period_type: Optional[str],
) -> PeriodType:
    """Normalize period type from arbitrary source wording."""

    if not period_type:
        return PeriodType.ANNUAL

    cleaned = normalize_text(period_type)

    aliases: dict[str, PeriodType] = {
        "annual": PeriodType.ANNUAL,
        "year": PeriodType.ANNUAL,
        "full year": PeriodType.ANNUAL,
        "fy": PeriodType.ANNUAL,

        "quarter": PeriodType.QUARTERLY,
        "quarterly": PeriodType.QUARTERLY,
        "q1": PeriodType.QUARTERLY,
        "q2": PeriodType.QUARTERLY,
        "q3": PeriodType.QUARTERLY,
        "q4": PeriodType.QUARTERLY,

        "half year": PeriodType.HALF_YEAR,
        "half-year": PeriodType.HALF_YEAR,
        "half yearly": PeriodType.HALF_YEAR,
        "h1": PeriodType.HALF_YEAR,
        "h2": PeriodType.HALF_YEAR,

        "nine months": PeriodType.NINE_MONTH,
        "9 months": PeriodType.NINE_MONTH,
        "nine month": PeriodType.NINE_MONTH,
        "9 month": PeriodType.NINE_MONTH,

        "ttm": PeriodType.TTM,
        "trailing twelve months": PeriodType.TTM,

        "point in time": PeriodType.POINT_IN_TIME,
        "balance sheet": PeriodType.POINT_IN_TIME,
    }

    return aliases.get(cleaned, PeriodType.ANNUAL)


def normalize_fiscal_period(
    fiscal_period: Optional[str],
) -> Optional[str]:
    """
    Normalize fiscal-period labels.

    Examples:
        "Q1 FY2025" -> "Q1"
        "FY2025"    -> "FY"
        "H1 FY2025" -> "H1"
    """

    if not fiscal_period:
        return None

    cleaned = fiscal_period.strip().upper()

    patterns = (
        (r"\bQ([1-4])\b", r"Q\1"),
        (r"\bH([12])\b", r"H\1"),
    )

    for pattern, replacement in patterns:
        match = re.search(pattern, cleaned)

        if match:
            return replacement

    if "TTM" in cleaned:
        return "TTM"

    if "FY" in cleaned:
        return "FY"

    return cleaned


# ============================================================
# NUMERIC NORMALIZATION
# ============================================================


def parse_numeric_value(
    value: Any,
) -> Optional[float]:
    """
    Parse common financial number representations.

    Supported examples:

        6,622
        6.622
        "6,622"
        "CHF 6.622 billion"
        "€3.5bn"
        "(120)"
        "-120"
    """

    if value is None:
        return None

    if isinstance(value, bool):
        return None

    if isinstance(value, (int, float)):
        numeric = float(value)

        if math.isfinite(numeric):
            return numeric

        return None

    text = str(value).strip()

    if not text:
        return None

    negative_parentheses = (
        text.startswith("(")
        and text.endswith(")")
    )

    text = text.strip("()")

    # Remove common currency symbols.
    text = re.sub(r"[€£$₹]", "", text)

    # Remove percentage sign only here;
    # the unit is handled separately.
    text = text.replace("%", "")

    # Remove ordinary whitespace.
    text = text.replace(" ", "")

    # Remove thousands separators.
    #
    # This deliberately handles:
    # 6,622
    # 6,622.5
    text = text.replace(",", "")

    # Search for the first valid numeric representation.
    match = re.search(
        r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?",
        text,
    )

    if not match:
        return None

    numeric = float(match.group())

    if negative_parentheses:
        numeric = -abs(numeric)

    if not math.isfinite(numeric):
        return None

    return numeric


# ============================================================
# SCALE NORMALIZATION
# ============================================================


SCALE_MULTIPLIERS: dict[str, float] = {
    "thousand": 1_000,
    "thousands": 1_000,
    "k": 1_000,

    "million": 1_000_000,
    "millions": 1_000_000,
    "m": 1_000_000,

    "billion": 1_000_000_000,
    "billions": 1_000_000_000,
    "bn": 1_000_000_000,
    "b": 1_000_000_000,

    "trillion": 1_000_000_000_000,
    "trillions": 1_000_000_000_000,
    "tn": 1_000_000_000_000,
    "t": 1_000_000_000_000,
}


def detect_scale_multiplier(text: str) -> float:
    """Detect thousand/million/billion scale from text."""

    cleaned = normalize_text(text)

    # Check longest terms first.
    for scale in (
        "trillion",
        "trillions",
        "billion",
        "billions",
        "million",
        "millions",
        "thousand",
        "thousands",
        "tn",
        "bn",
        "mn",
        "tn",
        "t",
        "b",
        "m",
        "k",
    ):
        # Avoid matching arbitrary letters in words.
        pattern = rf"(?<![a-z]){re.escape(scale)}(?![a-z])"

        if re.search(pattern, cleaned):
            if scale == "mn":
                return 1_000_000

            return SCALE_MULTIPLIERS.get(scale, 1.0)

    return 1.0


def parse_scaled_numeric_value(
    value: Any,
) -> Optional[float]:
    """
    Parse a number and apply its textual scale.

    Example:
        "€3.5 billion" -> 3,500,000,000
    """

    numeric = parse_numeric_value(value)

    if numeric is None:
        return None

    multiplier = detect_scale_multiplier(str(value))

    return numeric * multiplier


# ============================================================
# PERCENT NORMALIZATION
# ============================================================


def parse_percentage(
    value: Any,
) -> Optional[float]:
    """
    Parse a percentage into percentage points.

    Examples:
        "8.1%" -> 8.1
        8.1    -> 8.1
        "0.081" -> 8.1 only when explicitly supplied as a decimal ratio
        by callers using decimal_to_percentage().
    """

    numeric = parse_numeric_value(value)

    if numeric is None:
        return None

    return numeric


def decimal_to_percentage(value: Any) -> Optional[float]:
    """Convert decimal ratios such as 0.081 into 8.1%."""

    numeric = parse_numeric_value(value)

    if numeric is None:
        return None

    return numeric * 100


# ============================================================
# DERIVED METRICS
# ============================================================


def calculate_growth(
    current: Optional[float],
    previous: Optional[float],
) -> Optional[float]:
    """
    Calculate percentage growth.

    Returns percentage points, e.g.:
        100 -> 110 = 10.0
    """

    if current is None or previous is None:
        return None

    if previous == 0:
        return None

    return ((current - previous) / abs(previous)) * 100


def calculate_margin(
    numerator: Optional[float],
    revenue: Optional[float],
) -> Optional[float]:
    """
    Calculate a margin as percentage points.
    """

    if numerator is None or revenue is None:
        return None

    if revenue == 0:
        return None

    return (numerator / revenue) * 100


def calculate_net_debt(
    total_debt: Optional[float],
    cash: Optional[float],
) -> Optional[float]:
    """Calculate net debt."""

    if total_debt is None or cash is None:
        return None

    return total_debt - cash


# ============================================================
# FACT NORMALIZATION
# ============================================================


def normalize_financial_fact(
    *,
    competitor_id: str,
    metric: str,
    value: Any,
    unit: str | FinancialUnit = FinancialUnit.CURRENCY,
    currency: Optional[str] = None,
    fiscal_year: Optional[int] = None,
    fiscal_period: Optional[str] = None,
    period_type: Optional[str] = None,
    source_id: Optional[str] = None,
    source_page: Optional[int] = None,
    source_section: Optional[str] = None,
    segment_name: Optional[str] = None,
    geographic_region: Optional[str] = None,
    extraction_method: Optional[str] = None,
    confidence_score: Optional[float] = None,
    metadata: Optional[dict[str, Any]] = None,
) -> NormalizedFinancialFact:
    """
    Convert a raw extracted financial value into RivalMap's
    canonical financial fact.

    No information is intentionally discarded.
    """

    metric_code = normalize_metric_code(metric)

    metric_name = get_metric_display_name(metric_code)

    if isinstance(unit, FinancialUnit):
        normalized_unit = unit
    else:
        try:
            normalized_unit = FinancialUnit(str(unit).lower())
        except ValueError:
            normalized_unit = FinancialUnit.CURRENCY

    if normalized_unit == FinancialUnit.PERCENT:
        numeric_value = parse_percentage(value)
    elif normalized_unit == FinancialUnit.COUNT:
        numeric_value = parse_numeric_value(value)
    else:
        numeric_value = parse_scaled_numeric_value(value)

    if numeric_value is None:
        raise ValueError(
            f"Could not parse financial value: {value!r}"
        )

    normalized_currency = normalize_currency(currency)

    period_enum = normalize_period_type(period_type)

    return NormalizedFinancialFact(
        competitor_id=competitor_id,
        metric_code=metric_code,
        metric_name=metric_name,
        value=numeric_value,
        unit=normalized_unit,
        original_value=parse_numeric_value(value),
        original_value_text=str(value) if value is not None else None,
        original_currency=normalized_currency,
        normalized_value=numeric_value,
        normalized_currency=normalized_currency,
        period_type=period_enum,
        fiscal_year=fiscal_year,
        fiscal_period=normalize_fiscal_period(fiscal_period),
        segment_name=segment_name,
        geographic_region=geographic_region,
        source_id=source_id,
        source_page=source_page,
        source_section=source_section,
        extraction_method=extraction_method,
        confidence_score=confidence_score,
        metadata=metadata or {},
    )


# ============================================================
# FACT VALIDATION HELPERS
# ============================================================


def validate_normalized_fact(
    fact: NormalizedFinancialFact,
) -> list[str]:
    """
    Return validation errors for a normalized financial fact.

    Empty list = no structural errors.
    """

    errors: list[str] = []

    if not fact.competitor_id.strip():
        errors.append("competitor_id is required")

    if not fact.metric_code.strip():
        errors.append("metric_code is required")

    if not math.isfinite(fact.value):
        errors.append("value must be finite")

    if fact.unit == FinancialUnit.CURRENCY:
        if not fact.original_currency:
            errors.append(
                "currency is required for currency-valued metrics"
            )

    if fact.fiscal_year is not None:
        if fact.fiscal_year < 1900 or fact.fiscal_year > 2200:
            errors.append("fiscal_year is outside supported range")

    if fact.source_page is not None and fact.source_page < 1:
        errors.append("source_page must be >= 1")

    if fact.confidence_score is not None:
        if not 0 <= fact.confidence_score <= 1:
            errors.append(
                "confidence_score must be between 0 and 1"
            )

    return errors


# ============================================================
# BATCH NORMALIZATION
# ============================================================


def normalize_financial_facts(
    raw_facts: list[dict[str, Any]],
) -> list[NormalizedFinancialFact]:
    """
    Normalize a batch of extracted financial facts.

    Each dictionary must contain:
        competitor_id
        metric
        value

    Other fields are optional.
    """

    normalized: list[NormalizedFinancialFact] = []

    for index, raw in enumerate(raw_facts):
        if "competitor_id" not in raw:
            raise ValueError(
                f"Financial fact #{index} is missing competitor_id"
            )

        if "metric" not in raw:
            raise ValueError(
                f"Financial fact #{index} is missing metric"
            )

        if "value" not in raw:
            raise ValueError(
                f"Financial fact #{index} is missing value"
            )

        fact = normalize_financial_fact(
            competitor_id=str(raw["competitor_id"]),
            metric=str(raw["metric"]),
            value=raw["value"],
            unit=raw.get("unit", FinancialUnit.CURRENCY),
            currency=raw.get("currency"),
            fiscal_year=raw.get("fiscal_year"),
            fiscal_period=raw.get("fiscal_period"),
            period_type=raw.get("period_type"),
            source_id=raw.get("source_id"),
            source_page=raw.get("source_page"),
            source_section=raw.get("source_section"),
            segment_name=raw.get("segment_name"),
            geographic_region=raw.get("geographic_region"),
            extraction_method=raw.get("extraction_method"),
            confidence_score=raw.get("confidence_score"),
            metadata=raw.get("metadata"),
        )

        normalized.append(fact)

    return normalized


# ============================================================
# PUBLIC EXPORTS
# ============================================================


__all__ = [
    "PeriodType",
    "FinancialUnit",
    "NormalizedFinancialFact",
    "METRIC_ALIASES",
    "METRIC_DISPLAY_NAMES",
    "normalize_text",
    "normalize_metric_code",
    "get_metric_display_name",
    "normalize_currency",
    "normalize_period_type",
    "normalize_fiscal_period",
    "parse_numeric_value",
    "parse_scaled_numeric_value",
    "parse_percentage",
    "decimal_to_percentage",
    "calculate_growth",
    "calculate_margin",
    "calculate_net_debt",
    "normalize_financial_fact",
    "validate_normalized_fact",
    "normalize_financial_facts",
]