"""
Governance Intelligence Engine
================================
Thin orchestration layer that wraps the existing scraper functions into the
standard Engine contract defined in engines/__init__.py.

IMPORTANT: This file does NOT modify or duplicate any scraper logic.
The actual scraping lives in:
  board.py          — board of directors
  executives.py     — executive committee
  shareholders.py   — significant shareholders
  scraper.py        — generic people extractor (used by board.py)
  theorg.py         — TheOrg.com leadership data

This engine class only:
  1. Reads URLs from the competitor config.
  2. Calls the scraper functions.
  3. Collects results into a standard EngineResult.
  4. Handles per-URL errors without destroying accumulated data.
"""
from __future__ import annotations

from typing import Any

from engines import EngineResult

from .board import scrape_board
from .executives import scrape_executives
from .shareholders import scrape_shareholders


class GovernanceEngine:
    """
    Orchestrates all governance sub-scrapers for a single competitor.

    Config keys read from competitor config:
        governance.board_urls         list[str]
        governance.executive_urls     list[str]
        governance.shareholder_urls   list[str]
    """

    engine_id = "governance"

    def source_keys(self) -> list[str]:
        return ["board", "executives", "shareholders"]

    def run(self, config: dict[str, Any]) -> EngineResult:
        governance = config.get("governance", {})
        board_urls       = governance.get("board_urls", [])
        executive_urls   = governance.get("executive_urls", [])
        shareholder_urls = governance.get("shareholder_urls", [])

        all_source_urls: list[str] = board_urls + executive_urls + shareholder_urls

        board: list[dict[str, Any]] = []
        executives: list[dict[str, Any]] = []
        shareholders: list[dict[str, Any]] = []
        errors: list[str] = []

        # ── Board ──────────────────────────────────────────────────────────────
        for url in board_urls:
            try:
                board.extend(scrape_board(url))
            except Exception as exc:
                errors.append(f"board@{url}: {exc}")
                print(f"[GOV][ENGINE] Board scrape failed for {url}: {exc}")

        # ── Executives ─────────────────────────────────────────────────────────
        for url in executive_urls:
            try:
                executives.extend(scrape_executives(url))
            except Exception as exc:
                errors.append(f"executives@{url}: {exc}")
                print(f"[GOV][ENGINE] Executive scrape failed for {url}: {exc}")

        # ── Shareholders ───────────────────────────────────────────────────────
        for url in shareholder_urls:
            try:
                shareholders.extend(scrape_shareholders(url))
            except Exception as exc:
                errors.append(f"shareholders@{url}: {exc}")
                print(f"[GOV][ENGINE] Shareholder scrape failed for {url}: {exc}")

        total = len(board) + len(executives) + len(shareholders)
        has_some_data = total > 0

        # A partial failure is still ok=True so existing DB data is not wiped.
        # ok=False is reserved for total failure (no data + hard error).
        ok = has_some_data or not errors

        return EngineResult(
            engine_id=self.engine_id,
            records={
                "board": board,
                "executives": executives,
                "shareholders": shareholders,
            },
            source_urls=all_source_urls,
            ok=ok,
            error="; ".join(errors) if errors and not has_some_data else None,
        )
