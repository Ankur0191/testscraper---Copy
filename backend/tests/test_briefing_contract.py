from __future__ import annotations

import ast
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SERVICE = ROOT / "backend" / "briefings" / "service.py"


def _module_assignments():
    source = SERVICE.read_text(encoding="utf-8")
    module = ast.parse(source, filename=str(SERVICE))
    values = {}
    for node in module.body:
        if isinstance(node, ast.Assign):
            targets, expression = node.targets, node.value
        elif isinstance(node, ast.AnnAssign):
            targets, expression = [node.target], node.value
        else:
            continue
        for target in targets:
            if not isinstance(target, ast.Name):
                continue
            if target.id == "OUTPUT_SCHEMA":
                schema_expression = ast.Expression(body=expression)
                values[target.id] = eval(
                    compile(schema_expression, str(SERVICE), "eval"),
                    {"__builtins__": {}, "str": str, "PERIODS": (7, 10, 30, 90)},
                )
            elif target.id == "SYSTEM_INSTRUCTIONS":
                values[target.id] = ast.literal_eval(expression)
    return values


def test_briefing_output_schema_is_python_evaluable_and_json_compatible():
    assignments = _module_assignments()
    schema = assignments["OUTPUT_SCHEMA"]

    assert schema["type"] == "object"

    def validate_strict_objects(value):
        if isinstance(value, dict):
            if value.get("type") == "object":
                properties = set(value.get("properties", {}))
                assert set(value.get("required", [])) == properties
                assert value.get("additionalProperties") is False
            for child in value.values():
                validate_strict_objects(child)
        elif isinstance(value, list):
            for child in value:
                validate_strict_objects(child)

    validate_strict_objects(schema)
    periods = schema["properties"]["periods"]["properties"]
    assert set(periods) == {"7", "10", "30", "90"}

    required_sections = {
        "financial_readthrough",
        "hiring_validation",
        "governance_readthrough",
        "notification_readthrough",
        "leap_impact",
        "recommended_actions",
    }
    for period_schema in periods.values():
        period = period_schema["properties"]
        assert required_sections.issubset(period)
        for section in required_sections:
            insight_schema = period[section]["items"]
            assert insight_schema["type"] == "object"
            assert insight_schema["additionalProperties"] is False


def test_briefing_prompt_keeps_cross_pillar_and_leap_instructions():
    prompt = _module_assignments()["SYSTEM_INSTRUCTIONS"]
    for phrase in (
        "FINANCIAL INTELLIGENCE",
        "HIRING AND EXECUTION VALIDATION",
        "GOVERNANCE, OWNERSHIP AND DECISION-MAKERS",
        "INTELLIGENCE NOTIFICATION CENTRE",
        "LEAP STRATEGY READ-THROUGH",
        "EXECUTIVE RESPONSE AND ACTIONS",
    ):
        assert phrase in prompt
