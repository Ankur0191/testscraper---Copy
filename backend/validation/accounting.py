"""
RivalMap Financial Intelligence
Accounting relationship validation.

This module validates relationships between multiple financial facts.

Examples:
- EBITDA margin vs EBITDA / revenue
- EBIT margin vs EBIT / revenue
- Net debt vs debt - cash
- Revenue growth vs prior-year revenue
- Basic profitability relationships
"""

from __future__ import annotations

from collections import defaultdict
from typing import Iterable, Optional

from normalization.financial import (
    NormalizedFinancialFact,
    calculate_growth,
    calculate_margin,
    calculate_net_debt,
)

from validation.financial import (
    ValidationIssue,
    ValidationResult,
)


# ============================================================
# HELPERS
# ============================================================


def _key(fact: NormalizedFinancialFact) -> tuple:
    """
    Create a comparable fact grouping key.

    Facts are only compared when they refer to the same:
    competitor, year, period, segment, and geography.
    """

    return (
        fact.competitor_id,
        fact.fiscal_year,
        fact.fiscal_period,
        fact.period_type,
        fact.segment_name,
        fact.geographic_region,
    )


def _relative_difference(
    actual: float,
    expected: float,
) -> Optional[float]:
    """
    Calculate relative difference.

    Returns None where comparison is undefined.
    """

    denominator = max(abs(expected), 1e-9)

    return abs(actual - expected) / denominator


# ============================================================
# MARGIN CHECKS
# ============================================================


def validate_ebitda_margin(
    facts: Iterable[NormalizedFinancialFact],
    tolerance: float = 0.02,
) -> list[ValidationIssue]:
    """
    Verify EBITDA margin ~= EBITDA / revenue.

    tolerance = 0.02 means 2% relative tolerance.
    """

    grouped: dict[tuple, dict[str, NormalizedFinancialFact]] = defaultdict(dict)

    for fact in facts:
        grouped[_key(fact)][fact.metric_code] = fact

    issues: list[ValidationIssue] = []

    for key, metrics in grouped.items():
        revenue = metrics.get("revenue")
        ebitda = metrics.get("ebitda")
        margin = metrics.get("ebitda_margin")

        if not revenue or not ebitda or not margin:
            continue

        expected = calculate_margin(
            ebitda.value,
            revenue.value,
        )

        if expected is None:
            continue

        difference = _relative_difference(
            margin.value,
            expected,
        )

        if difference is not None and difference > tolerance:
            issues.append(
                ValidationIssue(
                    code="ebitda_margin_mismatch",
                    message=(
                        f"Reported EBITDA margin {margin.value:.2f}% "
                        f"does not reconcile with EBITDA/revenue "
                        f"of {expected:.2f}%."
                    ),
                    severity="warning",
                    field="ebitda_margin",
                )
            )

    return issues


# ============================================================
# EBIT MARGIN CHECKS
# ============================================================


def validate_ebit_margin(
    facts: Iterable[NormalizedFinancialFact],
    tolerance: float = 0.02,
) -> list[ValidationIssue]:
    """Verify EBIT margin ~= EBIT / revenue."""

    grouped: dict[tuple, dict[str, NormalizedFinancialFact]] = defaultdict(dict)

    for fact in facts:
        grouped[_key(fact)][fact.metric_code] = fact

    issues: list[ValidationIssue] = []

    for key, metrics in grouped.items():
        revenue = metrics.get("revenue")
        ebit = metrics.get("ebit")
        margin = metrics.get("ebit_margin")

        if not revenue or not ebit or not margin:
            continue

        expected = calculate_margin(
            ebit.value,
            revenue.value,
        )

        if expected is None:
            continue

        difference = _relative_difference(
            margin.value,
            expected,
        )

        if difference is not None and difference > tolerance:
            issues.append(
                ValidationIssue(
                    code="ebit_margin_mismatch",
                    message=(
                        f"Reported EBIT margin {margin.value:.2f}% "
                        f"does not reconcile with EBIT/revenue "
                        f"of {expected:.2f}%."
                    ),
                    severity="warning",
                    field="ebit_margin",
                )
            )

    return issues


# ============================================================
# NET DEBT CHECK
# ============================================================


def validate_net_debt(
    facts: Iterable[NormalizedFinancialFact],
    tolerance: float = 0.02,
) -> list[ValidationIssue]:
    """
    Verify net debt ~= total debt - cash.
    """

    grouped: dict[tuple, dict[str, NormalizedFinancialFact]] = defaultdict(dict)

    for fact in facts:
        grouped[_key(fact)][fact.metric_code] = fact

    issues: list[ValidationIssue] = []

    for metrics in grouped.values():
        debt = metrics.get("total_debt")
        cash = metrics.get("cash")
        net_debt = metrics.get("net_debt")

        if not debt or not cash or not net_debt:
            continue

        expected = calculate_net_debt(
            debt.value,
            cash.value,
        )

        if expected is None:
            continue

        difference = _relative_difference(
            net_debt.value,
            expected,
        )

        if difference is not None and difference > tolerance:
            issues.append(
                ValidationIssue(
                    code="net_debt_mismatch",
                    message=(
                        f"Reported net debt {net_debt.value:,.2f} "
                        f"does not reconcile with debt - cash "
                        f"of {expected:,.2f}."
                    ),
                    severity="warning",
                    field="net_debt",
                )
            )

    return issues


# ============================================================
# REVENUE GROWTH CHECK
# ============================================================


def validate_revenue_growth(
    facts: Iterable[NormalizedFinancialFact],
    tolerance: float = 0.03,
) -> list[ValidationIssue]:
    """
    Verify reported revenue growth against current and prior-year revenue.

    A 3% relative tolerance is used because companies may report growth
    using constant currencies, organic growth, acquisitions, or other
    definitions.
    """

    annual_revenue: dict[
        tuple[str, Optional[str], Optional[str]],
        dict[int, NormalizedFinancialFact],
    ] = defaultdict(dict)

    reported_growth: list[NormalizedFinancialFact] = []

    for fact in facts:
        if fact.metric_code == "revenue":
            if fact.fiscal_year is not None:
                key = (
                    fact.competitor_id,
                    fact.segment_name,
                    fact.geographic_region,
                )
                annual_revenue[key][fact.fiscal_year] = fact

        elif fact.metric_code == "revenue_growth":
            reported_growth.append(fact)

    issues: list[ValidationIssue] = []

    for growth_fact in reported_growth:
        if growth_fact.fiscal_year is None:
            continue

        key = (
            growth_fact.competitor_id,
            growth_fact.segment_name,
            growth_fact.geographic_region,
        )

        current = annual_revenue.get(key, {}).get(
            growth_fact.fiscal_year
        )

        previous = annual_revenue.get(key, {}).get(
            growth_fact.fiscal_year - 1
        )

        if not current or not previous:
            continue

        expected = calculate_growth(
            current.value,
            previous.value,
        )

        if expected is None:
            continue

        difference = _relative_difference(
            growth_fact.value,
            expected,
        )

        if difference is not None and difference > tolerance:
            issues.append(
                ValidationIssue(
                    code="revenue_growth_mismatch",
                    message=(
                        f"Reported revenue growth "
                        f"{growth_fact.value:.2f}% differs from "
                        f"calculated growth {expected:.2f}%."
                    ),
                    severity="warning",
                    field="revenue_growth",
                )
            )

    return issues


# ============================================================
# PROFITABILITY RELATIONSHIPS
# ============================================================


def validate_profitability_relationships(
    facts: Iterable[NormalizedFinancialFact],
) -> list[ValidationIssue]:
    """
    Validate simple profitability relationships.

    EBITDA is normally expected to be >= EBIT, although accounting
    definitions and company adjustments can produce exceptions.
    """

    grouped: dict[tuple, dict[str, NormalizedFinancialFact]] = defaultdict(dict)

    for fact in facts:
        grouped[_key(fact)][fact.metric_code] = fact

    issues: list[ValidationIssue] = []

    for metrics in grouped.values():
        ebitda = metrics.get("ebitda")
        ebit = metrics.get("ebit")

        if not ebitda or not ebit:
            continue

        if ebitda.value < ebit.value:
            issues.append(
                ValidationIssue(
                    code="ebitda_below_ebit",
                    message=(
                        f"EBITDA ({ebitda.value:,.2f}) is below "
                        f"EBIT ({ebit.value:,.2f}). Review the "
                        "source definitions and extraction."
                    ),
                    severity="warning",
                    field="ebitda",
                )
            )

    return issues


# ============================================================
# MASTER ACCOUNTING VALIDATOR
# ============================================================


def validate_accounting_relationships(
    facts: Iterable[NormalizedFinancialFact],
) -> ValidationResult:
    """
    Run all accounting relationship checks.
    """

    facts_list = list(facts)

    issues: list[ValidationIssue] = []

    issues.extend(
        validate_ebitda_margin(facts_list)
    )

    issues.extend(
        validate_ebit_margin(facts_list)
    )

    issues.extend(
        validate_net_debt(facts_list)
    )

    issues.extend(
        validate_revenue_growth(facts_list)
    )

    issues.extend(
        validate_profitability_relationships(facts_list)
    )

    errors = [
        issue
        for issue in issues
        if issue.severity == "error"
    ]

    score = max(
        0.0,
        min(
            1.0,
            1.0 - min(len(issues) * 0.10, 0.70),
        ),
    )

    return ValidationResult(
        valid=len(errors) == 0,
        score=score,
        issues=issues,
    )


__all__ = [
    "validate_ebitda_margin",
    "validate_ebit_margin",
    "validate_net_debt",
    "validate_revenue_growth",
    "validate_profitability_relationships",
    "validate_accounting_relationships",
]