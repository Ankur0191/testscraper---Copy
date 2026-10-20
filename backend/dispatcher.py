"""
RivalMap — Engine Dispatcher
==============================
Registry-based engine runner. The dispatcher does not know or care about
the internal implementation of any engine — it only knows:

  1. How to look up an engine by engine_id.
  2. How to route its EngineResult through normalization.
  3. How to route normalized data through persistence.
  4. How to update source state.

Adding a new engine requires exactly two changes:
  1. Create engines/<name>/engine.py implementing the Engine protocol.
  2. Register it below: registry.register(MyEngine())

No if-elif chains. No engine-specific logic in this file.

Architecture flow:
  run_engine(engine_id, competitor, org_id, competitor_id, supabase)
      ↓
  engine.run(competitor_config)          → EngineResult
      ↓
  normalizer(engine_id, records, ...)    → list[NormalizedResult]
      ↓
  persister(engine_id, normalized, ...)  → counts
      ↓
  update_source_state(...)
"""
from __future__ import annotations

from datetime import timedelta
from typing import Any

from engines import Engine, EngineResult
from engines.governance.engine import GovernanceEngine
from engines.news.engine import NewsEngine
from engines.linkedin.engine import LinkedInEngine
from engines.financial.engine import FinancialEngine

from normalization.governance import normalize_governance
from normalization.news import normalize_news
from normalization.linkedin import normalize_linkedin
from normalization.financial import normalize_financial

from persistence.governance import persist_governance
from persistence.news import persist_news
from persistence.linkedin import persist_linkedin
from persistence.financial import persist_financial
from persistence.source_state import update_source_state

from scheduler.ttl import ENGINE_TTLS


# ── Engine Registry ────────────────────────────────────────────────────────────

class EngineRegistry:
    """
    Thread-safe registry mapping engine_id → Engine instance.
    All engines are singletons within the registry.
    """

    def __init__(self) -> None:
        self._engines: dict[str, Engine] = {}

    def register(self, engine: Engine) -> None:
        if not hasattr(engine, "engine_id") or not engine.engine_id:
            raise ValueError(f"Engine {engine!r} must have a non-empty engine_id")
        self._engines[engine.engine_id] = engine
        print(f"[DISPATCHER] Registered engine: {engine.engine_id}")

    def get(self, engine_id: str) -> Engine:
        engine = self._engines.get(engine_id)
        if engine is None:
            available = list(self._engines)
            raise ValueError(
                f"Unknown engine: {engine_id!r}. "
                f"Available: {available}"
            )
        return engine

    def all_ids(self) -> list[str]:
        return list(self._engines)


# ── Normalization + Persistence routing ────────────────────────────────────────
# Maps engine_id → (normalize_fn, persist_fn)
# Both functions accept (records_by_key, organization_id, competitor_id)
# and (supabase, normalized_results) respectively.

_NORMALIZERS = {
    "governance": normalize_governance,
    "news":       normalize_news,
    "linkedin":   normalize_linkedin,
    "financial":  normalize_financial,
}

_PERSISTERS = {
    "governance": persist_governance,
    "news":       persist_news,
    "linkedin":   persist_linkedin,
    "financial":  persist_financial,
}


# ── Build and populate the registry ───────────────────────────────────────────

registry = EngineRegistry()
registry.register(GovernanceEngine())
registry.register(NewsEngine())
registry.register(LinkedInEngine())
registry.register(FinancialEngine())   # stub — returns failure gracefully


# ── Public API ─────────────────────────────────────────────────────────────────

def run_engine(
    engine_id: str,
    competitor_config: dict[str, Any],
    organization_id: str,
    competitor_id: str,
    supabase=None,
) -> dict[str, Any]:
    """
    Run a single engine for one competitor.

    competitor_config:
        The competitor's config dict.  In CLI mode: loaded from
        config/companies/<name>.json.  In DB mode: assembled from
        competitors.scraping_urls JSONB.

    supabase:
        When provided, normalizes and persists results.
        When None (CLI / test mode), only scrapes and returns raw counts.

    Returns:
        {
          "engine_id": str,
          "ok": bool,
          "error": str | None,
          "counts": {sub_type: int, ...},
          "total": int,
        }
    """
    engine = registry.get(engine_id)

    # ── Update state: running ──────────────────────────────────────────────────
    if supabase:
        try:
            update_source_state(
                supabase, organization_id, competitor_id, engine_id,
                status="running",
            )
        except Exception as exc:
            print(f"[DISPATCHER] State update (running) failed: {exc}")

    # ── Execute engine ─────────────────────────────────────────────────────────
    print(f"[DISPATCHER] Running engine={engine_id} competitor={competitor_id[:8] if len(competitor_id) > 8 else competitor_id}…")
    result: EngineResult = engine.run(competitor_config)

    if not result.ok:
        print(f"[DISPATCHER] Engine {engine_id} failed: {result.error}")
        if supabase:
            try:
                update_source_state(
                    supabase, organization_id, competitor_id, engine_id,
                    status="failed",
                    error=result.error,
                )
            except Exception as exc:
                print(f"[DISPATCHER] State update (failed) failed: {exc}")
        return {
            "engine_id": engine_id,
            "ok": False,
            "error": result.error,
            "counts": {},
            "total": 0,
        }

    total = result.total_records()
    print(f"[DISPATCHER] Engine {engine_id} scraped {total} raw records")

    # ── Normalize + Persist ────────────────────────────────────────────────────
    counts: dict[str, int] = {}

    if supabase and total > 0:
        normalizer = _NORMALIZERS.get(engine_id)
        persister  = _PERSISTERS.get(engine_id)

        if normalizer and persister:
            try:
                normalized = normalizer(result.records, organization_id, competitor_id)
                counts = persister(supabase, normalized)
            except Exception as exc:
                print(f"[DISPATCHER] Normalize/persist failed for {engine_id}: {exc}")
                if supabase:
                    update_source_state(
                        supabase, organization_id, competitor_id, engine_id,
                        status="failed", error=str(exc),
                    )
                return {
                    "engine_id": engine_id,
                    "ok": False,
                    "error": str(exc),
                    "counts": {},
                    "total": total,
                }
        else:
            print(f"[DISPATCHER] No normalizer/persister for engine_id={engine_id}")

    # ── Update state: done ────────────────────────────────────────────────────
    if supabase:
        ttl = ENGINE_TTLS.get(engine_id)
        try:
            update_source_state(
                supabase, organization_id, competitor_id, engine_id,
                status="done",
                ttl=ttl,
            )
        except Exception as exc:
            print(f"[DISPATCHER] State update (done) failed: {exc}")

    return {
        "engine_id": engine_id,
        "ok": True,
        "error": None,
        "counts": counts,
        "total": total,
    }


def build_competitor_config(competitor_row: dict[str, Any]) -> dict[str, Any]:
    """
    Assemble a competitor_config dict from a Supabase competitors table row.

    The scraping_urls JSONB field should match the structure of
    config/companies/*.json files for backward compatibility.
    Falls back to loading from config/companies/ if scraping_urls is empty.
    """
    scraping_urls = competitor_row.get("scraping_urls") or {}

    if not scraping_urls:
        # Backward compat: load from file-based config
        from pathlib import Path
        import json
        slug = (competitor_row.get("slug") or "").lower().replace("-", "_")
        config_path = Path(__file__).parent / "config" / "companies" / f"{slug}.json"
        if config_path.exists():
            scraping_urls = json.loads(config_path.read_text(encoding="utf-8"))
            print(f"[DISPATCHER] Loaded config from file: {config_path.name}")

    return {
        "name": competitor_row.get("name", ""),
        **scraping_urls,
    }
