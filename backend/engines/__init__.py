"""
RivalMap — Intelligence Engine Contract
=========================================
Defines the shared data types and Protocol that every engine must satisfy.

Design rules:
  - Do NOT import from individual engines here.  Only define the contract.
  - Engines are registered in dispatcher.py, not here.
  - The Protocol is structural — existing code that already matches the
    signature satisfies it without inheriting from anything.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Protocol, runtime_checkable


# ── Canonical record keys understood by the normalization layer ────────────────
#
# Each engine is expected to return its records grouped under these keys.
# The values are lists of raw dicts — the normalization layer does the mapping.
#
#  governance  → {"board": [...], "executives": [...], "shareholders": [...]}
#  news        → {"news": [...], "acquisitions": [...], "announcements": [...]}
#  linkedin    → {"posts": [...], "jobs": [...]}
#  financial   → {"statements": [...], "segments": [...], "guidance": [...]}


@dataclass
class EngineResult:
    """
    Standard output container returned by every engine's run() method.

    records:
        Sub-type-keyed dict of raw scraped records (pre-normalization).
        The exact keys depend on the engine (see module docstring above).

    source_urls:
        All URLs that were fetched during this run.  Used for provenance.

    crawled_at:
        ISO-8601 UTC timestamp of when this run completed.

    ok:
        False if the engine raised an unrecoverable error.

    error:
        Human-readable error message when ok=False.
    """

    engine_id: str
    records: dict[str, list[dict[str, Any]]]
    source_urls: list[str]
    crawled_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    ok: bool = True
    error: str | None = None

    # ── Convenience helpers ────────────────────────────────────────────────────

    @classmethod
    def failure(cls, engine_id: str, error: str) -> "EngineResult":
        """Return a failed EngineResult without crashing calling code."""
        return cls(
            engine_id=engine_id,
            records={},
            source_urls=[],
            ok=False,
            error=error,
        )

    def total_records(self) -> int:
        return sum(len(v) for v in self.records.values())


@runtime_checkable
class Engine(Protocol):
    """
    Structural protocol every intelligence engine must satisfy.

    To register a new engine:
      1. Create engines/<name>/engine.py with a class matching this Protocol.
      2. Register it in dispatcher.py:  registry.register(MyEngine())

    No inheritance required.  No base class.  Pure duck-typing via Protocol.
    """

    #: Unique snake_case identifier, e.g. "governance", "financial"
    engine_id: str

    def run(self, config: dict[str, Any]) -> EngineResult:
        """
        Execute the engine for a single competitor.

        config:
            The competitor's configuration dict.  For DB-driven mode this comes
            from competitors.scraping_urls JSONB.  For CLI mode this is the
            contents of config/companies/<name>.json.

        Must never destroy existing DB data on failure.
        Must return EngineResult.failure(...) rather than raising on soft errors.
        """
        ...

    def source_keys(self) -> list[str]:
        """
        Return the sub-type keys this engine produces in EngineResult.records.
        E.g. ["board", "executives", "shareholders"] for governance.
        Used by the scheduler to create data_source_state rows.
        """
        ...
