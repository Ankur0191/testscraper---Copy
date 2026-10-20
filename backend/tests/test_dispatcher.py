"""
Tests for the engine dispatcher and engine registry.

These tests use the public dispatcher API without Supabase or network access.
Engines are exercised via mock competitor configs that don't trigger real scrapes.
"""
from __future__ import annotations

import pytest

from engines import EngineResult, Engine
from engines.governance.engine import GovernanceEngine
from engines.news.engine import NewsEngine
from engines.linkedin.engine import LinkedInEngine
from engines.financial.engine import FinancialEngine
from dispatcher import EngineRegistry, registry, run_engine


# ── EngineRegistry ─────────────────────────────────────────────────────────────

class TestEngineRegistry:
    def test_register_and_get(self):
        reg = EngineRegistry()
        engine = GovernanceEngine()
        reg.register(engine)
        assert reg.get("governance") is engine

    def test_get_unknown_raises(self):
        reg = EngineRegistry()
        with pytest.raises(ValueError, match="Unknown engine"):
            reg.get("nonexistent")

    def test_all_ids(self):
        reg = EngineRegistry()
        reg.register(GovernanceEngine())
        reg.register(NewsEngine())
        ids = reg.all_ids()
        assert "governance" in ids
        assert "news" in ids

    def test_register_missing_engine_id_raises(self):
        reg = EngineRegistry()

        class BadEngine:
            engine_id = ""

        with pytest.raises(ValueError, match="non-empty engine_id"):
            reg.register(BadEngine())  # type: ignore[arg-type]

    def test_duplicate_registration_overwrites(self):
        reg = EngineRegistry()
        e1 = GovernanceEngine()
        e2 = GovernanceEngine()
        reg.register(e1)
        reg.register(e2)
        assert reg.get("governance") is e2


# ── Global registry ───────────────────────────────────────────────────────────

class TestGlobalRegistry:
    def test_all_engines_registered(self):
        """All engines must be present in the global registry at startup."""
        ids = registry.all_ids()
        for expected in ("governance", "news", "linkedin", "financial"):
            assert expected in ids, f"Engine {expected!r} not registered in global registry"

    def test_engine_protocol_satisfaction(self):
        """All registered engines must satisfy the Engine Protocol."""
        for engine_id in registry.all_ids():
            engine = registry.get(engine_id)
            assert isinstance(engine, Engine), (
                f"Engine {engine_id!r} does not satisfy the Engine Protocol"
            )
            assert isinstance(engine.engine_id, str) and engine.engine_id
            assert callable(getattr(engine, "run", None))
            assert callable(getattr(engine, "source_keys", None))


# ── EngineResult ──────────────────────────────────────────────────────────────

class TestEngineResult:
    def test_failure_factory(self):
        r = EngineResult.failure("governance", "test error")
        assert r.ok is False
        assert r.error == "test error"
        assert r.engine_id == "governance"
        assert r.records == {}
        assert r.total_records() == 0

    def test_total_records(self):
        r = EngineResult(
            engine_id="governance",
            records={"board": [{"name": "A"}], "executives": [{"name": "B"}, {"name": "C"}]},
            source_urls=[],
        )
        assert r.total_records() == 3

    def test_ok_defaults_to_true(self):
        r = EngineResult(engine_id="news", records={}, source_urls=[])
        assert r.ok is True
        assert r.error is None


# ── FinancialEngine stub ──────────────────────────────────────────────────────

class TestFinancialEngineStub:
    def test_returns_failure_gracefully(self):
        """Financial engine must return failure, not raise."""
        engine = FinancialEngine()
        result = engine.run({})
        assert result.ok is False
        assert result.error is not None
        assert result.total_records() == 0

    def test_engine_id(self):
        assert FinancialEngine().engine_id == "financial"

    def test_source_keys_defined(self):
        keys = FinancialEngine().source_keys()
        assert isinstance(keys, list)
        assert len(keys) > 0


# ── GovernanceEngine with empty config ────────────────────────────────────────

class TestGovernanceEngineEmptyConfig:
    def test_empty_config_returns_ok_empty_result(self):
        """Engine must handle missing URL lists without raising."""
        engine = GovernanceEngine()
        result = engine.run({})
        # No URLs → nothing to scrape → ok=True, 0 records
        assert result.ok is True
        assert result.total_records() == 0
        assert result.records.get("board") == []
        assert result.records.get("executives") == []
        assert result.records.get("shareholders") == []

    def test_source_keys(self):
        keys = GovernanceEngine().source_keys()
        assert set(keys) == {"board", "executives", "shareholders"}


# ── NewsEngine with empty config ──────────────────────────────────────────────

class TestNewsEngineEmptyConfig:
    def test_empty_config_returns_ok_empty_result(self):
        engine = NewsEngine()
        result = engine.run({})
        assert result.ok is True
        assert result.total_records() == 0

    def test_source_keys(self):
        keys = NewsEngine().source_keys()
        assert set(keys) == {"news", "acquisitions", "announcements"}


# ── LinkedInEngine without session file ───────────────────────────────────────

class TestLinkedInEngineNoSession:
    def test_missing_session_returns_failure_not_raise(self):
        """Without a session file, engine must return failure, not raise."""
        import tempfile
        import os
        from engines.linkedin.engine import LinkedInEngine, _SESSION_FILE

        # Only run this test if the real session file doesn't exist
        if _SESSION_FILE.exists():
            pytest.skip("LinkedIn session file exists — skipping session-absent test")

        engine = LinkedInEngine()
        result = engine.run({"linkedin": {"company_url": "https://www.linkedin.com/company/test"}})
        assert result.ok is False
        assert "session" in result.error.lower()


# ── run_engine without Supabase ───────────────────────────────────────────────

class TestRunEngineWithoutSupabase:
    def test_governance_no_supabase(self):
        """run_engine with supabase=None must not raise and return counts={}."""
        result = run_engine(
            engine_id="governance",
            competitor_config={},
            organization_id="test-org",
            competitor_id="test-comp",
            supabase=None,
        )
        assert result["engine_id"] == "governance"
        assert result["ok"] is True
        assert result["counts"] == {}    # no DB = no persist = no counts

    def test_financial_no_supabase(self):
        """Financial stub must return ok=False gracefully."""
        result = run_engine(
            engine_id="financial",
            competitor_config={},
            organization_id="test-org",
            competitor_id="test-comp",
            supabase=None,
        )
        assert result["engine_id"] == "financial"
        assert result["ok"] is False

    def test_unknown_engine_raises(self):
        with pytest.raises(ValueError, match="Unknown engine"):
            run_engine(
                engine_id="unknown_engine",
                competitor_config={},
                organization_id="test-org",
                competitor_id="test-comp",
                supabase=None,
            )
