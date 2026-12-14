import unittest
from unittest.mock import Mock

from briefings.morning import choose_morning


class MorningTest(unittest.TestCase):
    def setUp(self):
        self.cards = [
            dict(headline=str(i), description="Facts", why_it_matters="Impact",
                 priority="high", sources=[dict(url=f"https://example.org/{i}",
                                                title=str(i), published_at="2026-12-14")])
            for i in range(6)
        ]
        self.companies = [
            {"competitor_name": name, "periods": {"7": {"cards": cards}}}
            for name, cards in [("A", self.cards[:3]), ("B", self.cards[3:])]
        ]
        self.client = Mock()

    def run_selection(self, ids):
        self.client.responses.create.return_value.output_text = '{"ids":' + str(ids) + '}'
        choose_morning(self.client, "test", self.companies, "A")

    def test_cross_company_order_and_limit(self):
        self.run_selection([4, 4, 0, 2, 5, 1])
        self.assertEqual([c.get("morning_rank") for c in self.cards], [2, None, 3, None, 1, 4])

    def test_invalid_index_does_not_mutate_snapshots(self):
        with self.assertRaises(ValueError):
            self.run_selection([-1])
        self.assertNotIn("morning_reviewed", self.companies[0]["periods"]["7"])

    def test_no_filler(self):
        for card in self.cards:
            card["priority"] = "low"
        self.run_selection([])
        self.client.responses.create.assert_not_called()
        self.assertTrue(self.companies[0]["periods"]["7"]["morning_reviewed"])
