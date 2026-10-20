"""
RivalMap Financial Intelligence
Individual financial fact validation.

This module performs structural and metric-level validation.
It does not write to the database.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Optional

from normalization.financial import (
    FinancialUnit,
    NormalizedFinancialFact,
)


# ============================================================
# VALIDATION RESULT
# ============================================================


@dataclass(slots=True)
class ValidationIssue:
    code: str
    message: str
    severity: str = "warning"
    field: Optional[str] = None


@dataclass(slots=True)
class ValidationResult:
    valid: bool
    score: float
    issues: list[ValidationIssue] = field(default_factory=list)

    @property
    def errors(self) -> list[ValidationIssue]:
        return [
            issue
            for issue in self.issues
            if issue.severity == "error"
        ]

    @property
    def warnings(self) -> list[ValidationIssue]:
        return [
            issue
            for issue in self.issues
            if issue.severity == "warning"
        ]


# ============================================================
# HELPERS
# ============================================================


def _issue(
    code: str,
    message: str,
    *,
    severity: str = "warning",
    field: Optional[str] = None,
) -> ValidationIssue:
    return ValidationIssue(
        code=code,
        message=message,
        severity=severity,
        field=field,
    )


def _is_finite(value: Optional[float]) -> bool:
    return value is not None and math.isfinite(value)


# ============================================================
# BASIC VALIDATION
# ============================================================


def validate_required_fields(
    fact: NormalizedFinancialFact,
) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    if not fact.competitor_id.strip():
        issues.append(
            _issue(
                "missing_competitor_id",
                "competitor_id is required.",
                severity="error",
                field="competitor_id",
            )
        )

    if not fact.metric_code.strip():
        issues.append(
            _issue(
                "missing_metric",
                "metric_code is required.",
                severity="error",
                field="metric_code",
            )
        )

    if not _is_finite(fact.value):
        issues.append(
            _issue(
                "invalid_value",
                "Financial value must be a finite number.",
                severity="error",
                field="value",
            )
        )

    return issues


# ============================================================
# VALUE VALIDATION
# ============================================================


def validate_value(
    fact: NormalizedFinancialFact,
) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    if not _is_finite(fact.value):
        return issues

    metric = fact.metric_code
    value = fact.value

    # Currency metrics are generally allowed to be negative
    # for metrics such as net income or free cash flow.
    non_negative_metrics = {
        "revenue",
        "employees",
        "cash",
        "total_debt",
        "total_assets",
        "total_liabilities",
        "equity",
        "ebitda",
        "adjusted_ebitda",
        "ebit",
        "adjusted_ebit",
        "profit_before_tax",
    }

    if metric in non_negative_metrics and value < 0:
        issues.append(
            _issue(
                "negative_value",
                f"{fact.metric_name} is negative ({value}). "
                "This may be valid in unusual circumstances, "
                "but requires review.",
                severity="warning",
                field="value",
            )
        )

    if metric == "revenue" and value <= 0:
        issues.append(
            _issue(
                "non_positive_revenue",
                "Revenue must normally be greater than zero.",
                severity="error",
                field="value",
            )
        )

    if metric == "employees":
        if value < 0:
            issues.append(
                _issue(
                    "negative_employees",
                    "Employee count cannot be negative.",
                    severity="error",
                    field="value",
                )
            )

        if value > 10_000_000:
            issues.append(
                _issue(
                    "suspicious_employees",
                    "Employee count exceeds 10 million and is likely "
                    "incorrect or improperly scaled.",
                    severity="warning",
                    field="value",
                )
            )

    return issues


# ============================================================
# PERCENTAGE VALIDATION
# ============================================================


def validate_percentages(
    fact: NormalizedFinancialFact,
) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    if fact.unit != FinancialUnit.PERCENT:
        return issues

    value = fact.value

    # Allow wider ranges than the usual -100% to +100% because
    # growth rates and exceptional financial events can exceed it.
    if value < -1000 or value > 1000:
        issues.append(
            _issue(
                "extreme_percentage",
                f"Percentage value {value:.2f}% is unusually large.",
                severity="warning",
                field="value",
            )
        )

    # Margins beyond +/-100% are possible in exceptional cases,
    # but should be reviewed rather than automatically rejected.
    margin_metrics = {
        "ebitda_margin",
        "ebit_margin",
        "net_margin",
    }

    if fact.metric_code in margin_metrics:
        if value < -100 or value > 100:
            issues.append(
                _issue(
                    "extreme_margin",
                    f"{fact.metric_name} of {value:.2f}% "
                    "falls outside the normal +/-100% range.",
                    severity="warning",
                    field="value",
                )
            )

    return issues


# ============================================================
# UNIT / METRIC VALIDATION
# ============================================================


def validate_metric_unit(
    fact: NormalizedFinancialFact,
) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    percentage_metrics = {
        "revenue_growth",
        "organic_growth",
        "ebitda_margin",
        "ebit_margin",
        "net_margin",
    }

    count_metrics = {
        "employees",
    }

    if fact.metric_code in percentage_metrics:
        if fact.unit != FinancialUnit.PERCENT:
            issues.append(
                _issue(
                    "wrong_unit",
                    f"{fact.metric_name} should normally use "
                    "unit='percent'.",
                    severity="error",
                    field="unit",
                )
            )

    if fact.metric_code in count_metrics:
        if fact.unit != FinancialUnit.COUNT:
            issues.append(
                _issue(
                    "wrong_unit",
                    f"{fact.metric_name} should normally use "
                    "unit='count'.",
                    severity="error",
                    field="unit",
                )
            )

    currency_metrics = {
        "revenue",
        "ebitda",
        "adjusted_ebitda",
        "ebit",
        "adjusted_ebit",
        "profit_before_tax",
        "net_income",
        "operating_cash_flow",
        "free_cash_flow",
        "capex",
        "cash",
        "total_debt",
        "net_debt",
        "total_assets",
        "total_liabilities",
        "equity",
    }

    if fact.metric_code in currency_metrics:
        if fact.unit != FinancialUnit.CURRENCY:
            issues.append(
                _issue(
                    "wrong_unit",
                    f"{fact.metric_name} should normally use "
                    "unit='currency'.",
                    severity="error",
                    field="unit",
                )
            )

        if not fact.original_currency:
            issues.append(
                _issue(
                    "missing_currency",
                    f"{fact.metric_name} is currency-valued but "
                    "no currency was supplied.",
                    severity="error",
                    field="original_currency",
                )
            )

    return issues


# ============================================================
# PERIOD VALIDATION
# ============================================================


def validate_period(
    fact: NormalizedFinancialFact,
) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    if fact.fiscal_year is not None:
        if fact.fiscal_year < 1900 or fact.fiscal_year > 2200:
            issues.append(
                _issue(
                    "invalid_fiscal_year",
                    f"Fiscal year {fact.fiscal_year} is outside "
                    "the supported range.",
                    severity="error",
                    field="fiscal_year",
                )
            )

    if fact.source_page is not None and fact.source_page < 1:
        issues.append(
            _issue(
                "invalid_source_page",
                "source_page must be greater than or equal to 1.",
                severity="error",
                field="source_page",
            )
        )

    return issues


# ============================================================
# CONFIDENCE VALIDATION
# ============================================================


def validate_confidence(
    fact: NormalizedFinancialFact,
) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    if fact.confidence_score is not None:
        if not 0 <= fact.confidence_score <= 1:
            issues.append(
                _issue(
                    "invalid_confidence",
                    "confidence_score must be between 0 and 1.",
                    severity="error",
                    field="confidence_score",
                )
            )

    if fact.validation_score is not None:
        if not 0 <= fact.validation_score <= 1:
            issues.append(
                _issue(
                    "invalid_validation_score",
                    "validation_score must be between 0 and 1.",
                    severity="error",
                    field="validation_score",
                )
            )

    return issues


# ============================================================
# MASTER VALIDATOR
# ============================================================


def validate_financial_fact(
    fact: NormalizedFinancialFact,
) -> ValidationResult:
    """
    Validate one normalized financial fact.

    The validator is intentionally conservative:
    suspicious values become warnings unless they are structurally
    impossible or violate a required contract.
    """

    issues: list[ValidationIssue] = []

    validators = (
        validate_required_fields,
        validate_value,
        validate_percentages,
        validate_metric_unit,
        validate_period,
        validate_confidence,
    )

    for validator in validators:
        issues.extend(validator(fact))

    errors = [
        issue
        for issue in issues
        if issue.severity == "error"
    ]

    warnings = [
        issue
        for issue in issues
        if issue.severity == "warning"
    ]

    # Start at 1 and reduce according to issues.
    score = 1.0

    score -= min(len(errors) * 0.30, 0.90)
    score -= min(len(warnings) * 0.05, 0.25)

    score = max(0.0, min(1.0, score))

    return ValidationResult(
        valid=len(errors) == 0,
        score=score,
        issues=issues,
    )


def apply_validation(
    fact: NormalizedFinancialFact,
) -> ValidationResult:
    """
    Validate and update the fact's validation fields in place.
    """

    result = validate_financial_fact(fact)

    fact.validation_score = result.score

    if not result.valid:
        fact.validation_status = "rejected"
    elif result.warnings:
        fact.validation_status = "warning"
    else:
        fact.validation_status = "validated"

    return result


__all__ = [
    "ValidationIssue",
    "ValidationResult",
    "validate_required_fields",
    "validate_value",
    "validate_percentages",
    "validate_metric_unit",
    "validate_period",
    "validate_confidence",
    "validate_financial_fact",
    "apply_validation",
]