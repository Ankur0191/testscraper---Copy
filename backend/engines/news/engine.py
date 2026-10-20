"""
News Intelligence Engine
==========================
Thin orchestration wrapper for news, acquisitions, and announcements scrapers.

IMPORTANT: Does not modify scraper logic in scraper.py, acquisitions.py,
announcements.py, or news.py.

Config keys:
    news.news_urls          list[str]
    news.acquisition_urls   list[str]
    news.announcement_urls  list[str]
"""
from __future__ import annotations

from typing import Any

from engines import EngineResult

from .acquisitions import scrape_acquisitions
from .announcements import scrape_announcements
from .scraper import scrape_listing


class NewsEngine:
    engine_id = "news"

    def source_keys(self) -> list[str]:
        return ["news", "acquisitions", "announcements"]

    def run(self, config: dict[str, Any]) -> EngineResult:
        news_cfg = config.get("news", {})
        news_urls         = news_cfg.get("news_urls", [])
        acquisition_urls  = news_cfg.get("acquisition_urls", [])
        announcement_urls = news_cfg.get("announcement_urls", [])

        all_source_urls = news_urls + acquisition_urls + announcement_urls

        news_items: list[dict[str, Any]] = []
        acquisitions: list[dict[str, Any]] = []
        announcements: list[dict[str, Any]] = []
        errors: list[str] = []

        for url in news_urls:
            try:
                news_items.extend(scrape_listing(url, kind="news"))
            except Exception as exc:
                errors.append(f"news@{url}: {exc}")
                print(f"[NEWS][ENGINE] News scrape failed for {url}: {exc}")

        for url in acquisition_urls:
            try:
                acquisitions.extend(scrape_acquisitions(url))
            except Exception as exc:
                errors.append(f"acquisitions@{url}: {exc}")
                print(f"[NEWS][ENGINE] Acquisition scrape failed for {url}: {exc}")

        for url in announcement_urls:
            try:
                announcements.extend(scrape_announcements(url))
            except Exception as exc:
                errors.append(f"announcements@{url}: {exc}")
                print(f"[NEWS][ENGINE] Announcement scrape failed for {url}: {exc}")

        total = len(news_items) + len(acquisitions) + len(announcements)
        has_some_data = total > 0
        ok = has_some_data or not errors

        return EngineResult(
            engine_id=self.engine_id,
            records={
                "news": news_items,
                "acquisitions": acquisitions,
                "announcements": announcements,
            },
            source_urls=all_source_urls,
            ok=ok,
            error="; ".join(errors) if errors and not has_some_data else None,
        )
