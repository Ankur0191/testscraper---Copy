import sys
import unittest
from unittest.mock import MagicMock, patch
from uuid import uuid4

from briefings.alert_labels import classify


class SavedLabels(unittest.TestCase):
    @patch.dict("os.environ", OPENAI_API_KEY="test")
    @patch.dict(sys.modules, openai=MagicMock())
    @patch("briefings.alert_labels.generate")
    def test_reuse_and_race(self, generate):
        db = MagicMock()
        org, uid = uuid4(), str(uuid4())
        row = dict(id=uid, title="Results", created_at="2026-12-30", payload={"company_name":"Example"})
        label = dict(label="Financial", urgent=False, reason="Quarterly results")
        generate.return_value = {"labels":[dict(index=0, **label)]}
        table = db.table.return_value
        read = table.select.return_value.eq.return_value.in_.return_value.order.return_value.limit.return_value.execute.return_value
        read.data = [row]
        update = table.update.return_value.eq.return_value.eq.return_value
        claim = update.is_.return_value.is_.return_value.execute.return_value
        claim.data = []
        self.assertEqual(classify(db, org, [uid]), {})
        generate.assert_not_called()
        claim.data = [row]
        update.eq.return_value.execute.return_value.data = [row]
        self.assertEqual(classify(db, org, [uid]), {uid:label})
        row["payload"] = table.update.call_args.args[0]["payload"]
        self.assertEqual(row["payload"], {"company_name":"Example", "ai_assessment":label})
        self.assertEqual(classify(db, org, [uid]), {uid:label})
        generate.assert_called_once()
