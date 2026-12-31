import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch
from fastapi import HTTPException
from pydantic import ValidationError

from briefings.assistant import Request, generate, run, TASKS


def payload(task="alerts", creativity="balanced"):
    return Request(organization_id="00000000-0000-4000-8000-000000000001", task=task,
                   creativity=creativity, items=[{"title": "First"}, {"title": "Second"}])


def client(text):
    api = Mock()
    api.responses.create.return_value = SimpleNamespace(status="completed", output_text=text)
    return api


class AssistantTest(unittest.TestCase):
    def test_model_assigns_labels_and_order_is_restored(self):
        api = client(json.dumps({"labels": [
            {"index": 1, "label": "M&A", "urgent": True, "reason": "Context only"},
            {"index": 0, "label": "Financial", "urgent": False, "reason": "Emerging opportunity"}]}))
        result = generate(api, payload())
        self.assertEqual([x["label"] for x in result["labels"]], ["Financial", "M&A"])
        self.assertEqual([x["urgent"] for x in result["labels"]], [False, True])
        args = api.responses.create.call_args.kwargs
        self.assertEqual(args["temperature"], .1)
        self.assertFalse(args["store"])

    def test_no_legacy_urgency_or_inferred_category(self):
        for label, urgent in [("Key", False), ("Operational", "false"), ("Financial", None)]:
            items = [dict(index=i, label=label, urgent=urgent, reason="Example") for i in range(2)]
            with self.assertRaises(ValueError):
                generate(client(json.dumps({"labels": items})), payload())

    def test_incomplete_or_malformed_results_never_get_fallback_labels(self):
        for text in ('{"labels":[]}', 'invalid', '{"labels":[{"index":0},{"index":0}]}'):
            with self.assertRaises(ValueError):
                generate(client(text), payload("ratios"))

    def test_documents_have_bounded_creative_range(self):
        for task in TASKS:
            outputs = [generate(client("Summary [1]"), payload(task, level)) for level in
                       ("focused", "balanced", "exploratory")]
            a, b, c = [x["temperature"] for x in outputs]
            self.assertTrue(.1 <= a < b < c <= 1)
            self.assertEqual(outputs[0]["body"], "Summary [1]")

    def test_membership_and_missing_key(self):
        db = Mock()
        result = db.table.return_value.select.return_value.eq.return_value.eq.return_value.limit.return_value.execute.return_value
        for members, code in [([], 403), ([{"user_id": "user"}], 503)]:
            result.data = members
            with patch.dict("os.environ", OPENAI_API_KEY=""), self.assertRaises(HTTPException) as failure:
                run(payload(), "user", db)
            self.assertEqual(failure.exception.status_code, code)

    def test_payload_boundaries(self):
        for change in [{"task":"freeform"}, {"items":[]}, {"items":[{"title":"x"}]*21}, {"temperature":2}]:
            with self.assertRaises(ValidationError):
                Request(**{**payload().model_dump(), **change})

    def test_ad_report_respects_evidence_limits(self):
        req = payload("report")
        req.items = req.items[:1]
        req.items[0].title = "Ad intelligence · Google Ads · SGS"
        api = client("The advertiser is offering an audit service. The text suggests a new offer for manufacturers [1].")
        self.assertEqual(generate(api, req)["title"], "Advertising breakdown")
        self.assertIn("Market filters do not prove", api.responses.create.call_args.kwargs["instructions"])
