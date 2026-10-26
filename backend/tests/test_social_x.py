from __future__ import annotations

import unittest

from engines.social.x_api import (
    estimated_max_cost_usd,
    normalize_handle,
    normalize_post,
    post_url,
)


class NormalizeHandleTests(unittest.TestCase):
    def test_strips_at_symbol(self) -> None:
        self.assertEqual(normalize_handle("@SGS_SA"), "SGS_SA")

    def test_accepts_profile_url(self) -> None:
        self.assertEqual(normalize_handle("https://x.com/tuvcom_presse"), "tuvcom_presse")

    def test_rejects_company_name_as_guessed_handle(self) -> None:
        with self.assertRaises(ValueError):
            normalize_handle("TÜV Rheinland")

    def test_post_url(self) -> None:
        self.assertEqual(post_url("123", "SGS_SA"), "https://x.com/SGS_SA/status/123")
        self.assertEqual(post_url("123"), "https://x.com/i/web/status/123")


class NormalizePostTests(unittest.TestCase):
    def test_compact_post_mapping(self) -> None:
        result = normalize_post(
            {
                "id": "99",
                "text": "A public announcement",
                "author_id": "7",
                "created_at": "2026-10-27T00:00:00.000Z",
                "lang": "en",
                "public_metrics": {"like_count": 2, "reply_count": 1, "other_noise": 999},
            },
            organization_id="org-id",
            competitor_id="comp-id",
            source_kind="profile_timeline",
            username_fallback="SGS_SA",
        )
        self.assertEqual(result["external_id"], "99")
        self.assertEqual(result["post_url"], "https://x.com/SGS_SA/status/99")
        self.assertEqual(result["public_metrics"], {"like_count": 2, "reply_count": 1})
        self.assertNotIn("raw_payload", result)

    def test_expansion_resolves_search_author(self) -> None:
        result = normalize_post(
            {"id": "99", "text": "hello", "author_id": "7"},
            organization_id="org-id",
            competitor_id="comp-id",
            source_kind="public_mention_search",
            includes={"users": [{"id": "7", "username": "analyst_x"}]},
        )
        self.assertEqual(result["author_username"], "analyst_x")
        self.assertEqual(result["post_url"], "https://x.com/analyst_x/status/99")


class CostEstimateTests(unittest.TestCase):
    def test_cost_estimate(self) -> None:
        self.assertEqual(
            estimated_max_cost_usd(max_posts=100, user_lookups=5, post_read_usd=0.005, user_read_usd=0.01),
            0.55,
        )
        self.assertEqual(estimated_max_cost_usd(max_posts=-2, user_lookups=-1, post_read_usd=0.005, user_read_usd=0.01), 0.0)


if __name__ == "__main__":
    unittest.main()
