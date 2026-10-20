"""
Tests for normalization functions.

Tests are pure (no network, no DB) — they test the field mapping logic only.
"""
from __future__ import annotations

import pytest

from normalization.governance import (
    normalize_board_members,
    normalize_executives,
    normalize_shareholders,
    normalize_governance,
)
from normalization.news import normalize_news_items, normalize_news
from normalization.linkedin import normalize_posts, normalize_jobs


ORG_ID  = "00000000-0000-0000-0000-000000000001"
COMP_ID = "00000000-0000-0000-0000-000000000002"


# ── Governance — Board Members ─────────────────────────────────────────────────

class TestNormalizeBoard:
    _RAW = [
        {
            "name": "Gilbert Ghostine",
            "role": "Chair of the Board",
            "scope": "board",
            "source_url": "https://example.com/board",
            "profile_url": "https://example.com/gilbert",
            "image_url": None,
            "biography": None,
            "evidence": "Gilbert Ghostine Chair of the Board",
        }
    ]

    def test_basic_mapping(self):
        result = normalize_board_members(self._RAW, ORG_ID, COMP_ID)
        assert len(result.records) == 1
        row = result.records[0].db_row
        assert row["name"] == "Gilbert Ghostine"
        assert row["role"] == "Chair of the Board"
        assert row["sub_role"] == "board"       # scope → sub_role
        assert row["profile_url"] == "https://example.com/gilbert"

    def test_source_ref_attached(self):
        result = normalize_board_members(self._RAW, ORG_ID, COMP_ID)
        ref = result.records[0].source_ref
        assert ref.url == "https://example.com/board"
        assert ref.source_type == "company_website"

    def test_missing_name_skipped(self):
        raw = [{"name": "", "role": "Director", "source_url": "https://x.com"}]
        result = normalize_board_members(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_missing_role_skipped(self):
        raw = [{"name": "John Smith", "role": None, "source_url": "https://x.com"}]
        result = normalize_board_members(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_sub_type(self):
        result = normalize_board_members(self._RAW, ORG_ID, COMP_ID)
        assert result.sub_type == "board"
        assert result.engine_id == "governance"

    def test_empty_input(self):
        result = normalize_board_members([], ORG_ID, COMP_ID)
        assert result.records == []

    def test_raw_preserved(self):
        result = normalize_board_members(self._RAW, ORG_ID, COMP_ID)
        assert result.records[0].raw == self._RAW[0]


# ── Governance — Shareholders ──────────────────────────────────────────────────

class TestNormalizeShareholders:
    _RAW = [
        {
            "shareholder": "Groupe Bruxelles Lambert",   # NOTE: "shareholder" not "name"
            "percentage": 14.34,
            "unit": "percent",
            "as_of": "31 December 2025",
            "source_url": "https://sgs.com/shareholders",
            "final_url": "https://sgs.com/shareholders",
            "evidence": "Groupe Bruxelles Lambert, with 14.34%",
        }
    ]

    def test_shareholder_field_mapped_to_name(self):
        """The 'shareholder' key from scrapers must map to 'name' in DB."""
        result = normalize_shareholders(self._RAW, ORG_ID, COMP_ID)
        assert len(result.records) == 1
        row = result.records[0].db_row
        assert row["name"] == "Groupe Bruxelles Lambert"
        assert "shareholder" not in row          # raw key must not leak into db_row

    def test_percentage_is_float(self):
        result = normalize_shareholders(self._RAW, ORG_ID, COMP_ID)
        pct = result.records[0].db_row["percentage"]
        assert isinstance(pct, float)
        assert pct == 14.34

    def test_as_of_date_mapped(self):
        result = normalize_shareholders(self._RAW, ORG_ID, COMP_ID)
        assert result.records[0].db_row["as_of_date"] == "31 December 2025"

    def test_invalid_percentage_skipped(self):
        raw = [{"shareholder": "X", "percentage": 150.0, "source_url": "https://x.com"}]
        result = normalize_shareholders(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_evidence_in_source_metadata(self):
        result = normalize_shareholders(self._RAW, ORG_ID, COMP_ID)
        meta = result.records[0].source_ref.metadata
        assert "extracted_evidence" in meta

    def test_sub_type(self):
        result = normalize_shareholders(self._RAW, ORG_ID, COMP_ID)
        assert result.sub_type == "shareholders"


# ── Governance dispatch ────────────────────────────────────────────────────────

class TestNormalizeGovernanceDispatch:
    def test_returns_three_results(self):
        results = normalize_governance(
            {"board": [], "executives": [], "shareholders": []},
            ORG_ID, COMP_ID,
        )
        assert len(results) == 3
        sub_types = {r.sub_type for r in results}
        assert sub_types == {"board", "executives", "shareholders"}

    def test_missing_key_returns_empty_result(self):
        """Missing keys default to empty lists — must not raise."""
        results = normalize_governance({}, ORG_ID, COMP_ID)
        for r in results:
            assert r.records == []


# ── News ──────────────────────────────────────────────────────────────────────

class TestNormalizeNews:
    _RAW = [
        {
            "title": "SGS acquires Syntech",
            "url": "https://sgs.com/news/syntech",
            "source_url": "https://sgs.com/acquisitions",
            "category": "acquisition",
            "published_at": None,
            "summary": "SGS acquires Syntech for $50M",
            "scraped_at": "2026-09-01T10:00:00+00:00",
        }
    ]

    def test_basic_mapping(self):
        result = normalize_news_items(self._RAW, "acquisitions", ORG_ID, COMP_ID)
        assert len(result.records) == 1
        row = result.records[0].db_row
        assert row["title"] == "SGS acquires Syntech"
        assert row["url"] == "https://sgs.com/news/syntech"
        assert row["category"] == "acquisition"

    def test_sub_type_determines_category(self):
        """When raw category is missing, sub_type sets the category."""
        raw = [{"title": "A", "url": "https://x.com", "source_url": "https://x.com"}]
        result = normalize_news_items(raw, "announcements", ORG_ID, COMP_ID)
        assert result.records[0].db_row["category"] == "announcement"

    def test_missing_title_skipped(self):
        raw = [{"title": "", "url": "https://x.com", "source_url": "https://x.com"}]
        result = normalize_news_items(raw, "news", ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_missing_url_skipped(self):
        raw = [{"title": "Hello", "url": "", "source_url": "https://x.com"}]
        result = normalize_news_items(raw, "news", ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_dispatch_returns_three_results(self):
        results = normalize_news({"news": [], "acquisitions": [], "announcements": []}, ORG_ID, COMP_ID)
        assert len(results) == 3


# ── LinkedIn ──────────────────────────────────────────────────────────────────

class TestNormalizeLinkedIn:
    def test_posts_basic(self):
        raw = [{"url": "https://linkedin.com/feed/update/1", "author": "SGS", "published": "2 days ago", "text": "We are hiring"}]
        result = normalize_posts(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 1
        row = result.records[0].db_row
        assert row["url"] == "https://linkedin.com/feed/update/1"
        assert row["text"] == "We are hiring"
        assert row["published_raw"] == "2 days ago"  # not parsed to date

    def test_posts_missing_url_skipped(self):
        raw = [{"url": "", "text": "Hello", "author": "A"}]
        result = normalize_posts(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_posts_missing_text_skipped(self):
        raw = [{"url": "https://li.com/1", "text": "", "author": "A"}]
        result = normalize_posts(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 0

    def test_jobs_basic(self):
        raw = [{"title": "Data Analyst", "location": "Geneva", "posted": "Posted 2 days ago", "url": "https://li.com/jobs/1", "job_id": "12345"}]
        result = normalize_jobs(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 1
        row = result.records[0].db_row
        assert row["title"] == "Data Analyst"
        assert row["location"] == "Geneva"
        assert row["job_id"] == "12345"

    def test_jobs_missing_title_skipped(self):
        raw = [{"title": "", "location": "Geneva", "url": "https://li.com/1"}]
        result = normalize_jobs(raw, ORG_ID, COMP_ID)
        assert len(result.records) == 0
