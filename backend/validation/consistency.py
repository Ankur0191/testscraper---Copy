"""
RivalMap Financial Intelligence
Cross-source and cross-period consistency validation.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Iterable, Optional

from normalization.financial import NormalizedFinancialFact
from validation.financial import ValidationIssue, ValidationResult


# ============================================================
# DATA STRUCTURES
# ============================================================

@dataclass(slots=True)
class FactComparison:
    metric_code: str
    fiscal_year: Optional[int]
    values: list[float]
    minimum: float
    maximum: float
    difference: float
    relative_difference: float


# ============================================================
# GROUPING
# ============================================================

def consistency_key(
    fact: NormalizedFinancialFact,
) -> tuple:
    """Create a key for facts that should represent the same value."""

    return (
        fact.competitor_id,
        fact.metric_code,
        fact.fiscal_year,
        fact.fiscal_period,
        fact.period_type,
        fact.segment_name,
        fact.geographic_region,
        fact.original_currency,
    )


# ============================================================
# VALUE COMPARISON
# ============================================================

def compare_values(
    values: list[float],
    metric_code: str = "",
    fiscal_year: Optional[int] = None,
) -> Optional[FactComparison]:
    """Compare multiple values representing the same fact."""

    if len(values) < 2:
        return None

    minimum = min(values)
    maximum = max(values)

    difference = maximum - minimum

    denominator = max(
        abs(minimum),
        abs(maximum),
        1e-9,
    )

    relative_difference = difference / denominator

    return FactComparison(
        metric_code=metric_code,
        fiscal_year=fiscal_year,
        values=values,
        minimum=minimum,
        maximum=maximum,
        difference=difference,
        relative_difference=relative_difference,
    )


# ============================================================
# DUPLICATES
# ============================================================

def find_duplicates(
    facts: Iterable[NormalizedFinancialFact],
) -> list[ValidationIssue]:
    """
    Find identical records representing the same financial fact.
    """

    groups: dict[
        tuple,
        list[NormalizedFinancialFact],
    ] = defaultdict(list)

    for fact in facts:
        groups[consistency_key(fact)].append(fact)

    issues: list[ValidationIssue] = []

    for key, grouped_facts in groups.items():
        if len(grouped_facts) <= 1:
            continue

        unique_values = {
            round(fact.value, 8)
            for fact in grouped_facts
        }

        if len(unique_values) == 1:
            issues.append(
                ValidationIssue(
                    code="duplicate_financial_fact",
                    message=(
                        f"{len(grouped_facts)} records represent "
                        f"the same {key[1]} fact with the same value."
                    ),
                    severity="warning",
                    field="value",
                )
            )

    return issues


# ============================================================
# CONFLICTS
# ============================================================

def find_conflicts(
    facts: Iterable[NormalizedFinancialFact],
    tolerance: float = 0.02,
) -> list[ValidationIssue]:
    """
    Find materially conflicting values from different sources.

    A 2% default tolerance allows for ordinary rounding differences.
    """

    groups: dict[
        tuple,
        list[NormalizedFinancialFact],
    ] = defaultdict(list)

    for fact in facts:
        groups[consistency_key(fact)].append(fact)

    issues: list[ValidationIssue] = []

    for key, grouped_facts in groups.items():
        if len(grouped_facts) < 2:
            continue

        values = [
            fact.value
            for fact in grouped_facts
        ]

        comparison = compare_values(
            values,
            metric_code=key[1],
            fiscal_year=key[2],
        )

        if comparison is None:
            continue

        if comparison.relative_difference > tolerance:
            sources = [
                fact.source_id or "unknown"
                for fact in grouped_facts
            ]

            issues.append(
                ValidationIssue(
                    code="conflicting_financial_fact",
                    message=(
                        f"Conflicting values for {key[1]} "
                        f"in fiscal year {key[2]}: {values}. "
                        f"Sources: {sources}"
                    ),
                    severity="warning",
                    field="value",
                )
            )

    return issues


# ============================================================
# PERIOD DUPLICATES
# ============================================================

def detect_period_duplicates(
    facts: Iterable[NormalizedFinancialFact],
) -> list[ValidationIssue]:
    """
    Detect multiple records for the same period coming from
    the same source.
    """

    groups: dict[
        tuple,
        list[NormalizedFinancialFact],
    ] = defaultdict(list)

    for fact in facts:
        key = (
            fact.competitor_id,
            fact.metric_code,
            fact.fiscal_year,
            fact.fiscal_period,
            fact.period_type,
            fact.segment_name,
            fact.geographic_region,
        )

        groups[key].append(fact)

    issues: list[ValidationIssue] = []

    for key, grouped_facts in groups.items():

        if len(grouped_facts) <= 1:
            continue

        source_ids = {
            fact.source_id
            for fact in grouped_facts
            if fact.source_id
        }

        # Multiple sources are not necessarily a problem.
        # Same source producing multiple records is suspicious.
        if len(source_ids) <= 1:
            issues.append(
                ValidationIssue(
                    code="same_source_period_duplicate",
                    message=(
                        f"Multiple records exist for {key[1]} "
                        f"for fiscal year {key[2]}."
                    ),
                    severity="warning",
                    field="fiscal_period",
                )
            )

    return issues


# ============================================================
# EXTREME YEAR-OVER-YEAR MOVEMENT
# ============================================================

def detect_extreme_year_over_year_changes(
    facts: Iterable[NormalizedFinancialFact],
    threshold: float = 2.0,
) -> list[ValidationIssue]:
    """
    Detect revenue changes greater than 200% by default.

    This is a warning only because major acquisitions,
    divestitures, restructurings and other events can cause
    legitimate extreme movements.
    """

    revenue_by_group: dict[
        tuple[str, Optional[str], Optional[str]],
        dict[int, NormalizedFinancialFact],
    ] = defaultdict(dict)

    for fact in facts:

        if fact.metric_code != "revenue":
            continue

        if fact.period_type.value != "annual":
            continue

        if fact.fiscal_year is None:
            continue

        key = (
            fact.competitor_id,
            fact.segment_name,
            fact.geographic_region,
        )

        revenue_by_group[key][fact.fiscal_year] = fact

    issues: list[ValidationIssue] = []

    for key, yearly in revenue_by_group.items():

        years = sorted(yearly)

        for previous_year, current_year in zip(
            years,
            years[1:],
        ):

            previous = yearly[previous_year]
            current = yearly[current_year]

            if previous.value == 0:
                continue

            growth = (
                current.value - previous.value
            ) / abs(previous.value)

            if abs(growth) > threshold:
                issues.append(
                    ValidationIssue(
                        code="extreme_revenue_change",
                        message=(
                            f"Revenue changed by "
                            f"{growth * 100:.2f}% from "
                            f"{previous_year} to {current_year}. "
                            "Review source scale, currency and "
                            "company events."
                        ),
                        severity="warning",
                        field="value",
                    )
                )

    return issues


# ============================================================
# MASTER VALIDATOR
# ============================================================

def validate_cross_source_consistency(
    facts: Iterable[NormalizedFinancialFact],
) -> ValidationResult:
    """
    Run every cross-source and cross-period consistency check.
    """

    facts_list = list(facts)

    issues: list[ValidationIssue] = []

    issues.extend(
        find_duplicates(facts_list)
    )

    issues.extend(
        find_conflicts(facts_list)
    )

    issues.extend(
        detect_period_duplicates(facts_list)
    )

    issues.extend(
        detect_extreme_year_over_year_changes(facts_list)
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
            1.0 - min(len(issues) * 0.08, 0.60),
        ),
    )

    return ValidationResult(
        valid=len(errors) == 0,
        score=score,
        issues=issues,
    )


# ============================================================
# EXPORTS
# ============================================================

__all__ = [
    "FactComparison",
    "consistency_key",
    "compare_values",
    "find_duplicates",
    "find_conflicts",
    "detect_period_duplicates",
    "detect_extreme_year_over_year_changes",
    "validate_cross_source_consistency",
]