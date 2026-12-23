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
    assert schema["required"] == ["periods"]
    for period_schema in periods.values():
        period = period_schema["properties"]
        assert required_sections.issubset(period)
        for section in required_sections:
            section_schema = period[section]
            assert section_schema["maxItems"] == 2
            insight_schema = section_schema["items"]
            assert insight_schema["type"] == "object"
            assert insight_schema["additionalProperties"] is False
            assert insight_schema["properties"]["headline"]["maxLength"] == 180
            assert insight_schema["properties"]["description"]["maxLength"] == 320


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


def test_summary_highlights_are_bounded_and_grounded():
    schema = _module_assignments()["OUTPUT_SCHEMA"]
    assert schema["$defs"]["highlights"]["maxItems"] == 3
    for period in schema["properties"]["periods"]["properties"].values():
        for owner in (period, period["properties"]["cards"]["items"]):
            assert "highlights" in owner["required"]
            assert owner["properties"]["highlights"]["$ref"] == "#/$defs/highlights"

    # Run the preparation helpers without loading worker or API dependencies.
    import re
    tree = ast.parse(SERVICE.read_text(encoding="utf-8"))
    tree.body = [n for n in tree.body if isinstance(n, ast.FunctionDef)
                 and n.name in {"_as_text", "_validated_highlights"}]
    scope = {"re": re}
    exec(compile(tree, str(SERVICE), "exec"), scope)
    validate = scope["_validated_highlights"]
    def check(*items):
        return validate(list(items), ["Bids close tomorrow for digital assurance."],
                        {"A"}, {"A": {"title": "Bids close tomorrow"}})

    urgent = {"phrase": "Bids close tomorrow", "urgency": "critical", "source_id": "A"}
    assert check(urgent, urgent, dict(urgent, phrase="close tomorrow")) == [urgent]
    assert not check(dict(urgent, source_id="other"), dict(urgent, phrase="Bids close today"))
    assert not check(dict(urgent, phrase="sure"), dict(urgent, urgency="unknown"))
    assert check(dict(urgent, phrase="digital assurance"))[0]["urgency"] == "watch"
    assert validate(None, [], set(), {}) == []
