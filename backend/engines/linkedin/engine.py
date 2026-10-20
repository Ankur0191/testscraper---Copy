"""
LinkedIn Intelligence Engine
==============================
Thin orchestration wrapper for LinkedIn jobs and posts scrapers.

IMPORTANT: Does not modify scraper logic in jobs.py, posts.py, or session.py.

LinkedIn requires an active browser session stored in:
    backend/storage/session/linkedin_state.json

If the session file is absent, the engine returns EngineResult.failure()
rather than raising — existing DB data is preserved.

Config keys:
    linkedin.company_url          str       (for posts)
    linkedin.job_query.location   str       (for jobs)
    linkedin.job_query.title      str       (for jobs)
    linkedin.job_query.quantity   int       default 10
    linkedin.jobs_url             str       optional direct jobs URL
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from engines import EngineResult

from .jobs import scrape_jobs
from .posts import scrape_posts
from .session import LinkedInSessionError

_SESSION_FILE = Path(__file__).resolve().parents[2] / "storage" / "session" / "linkedin_state.json"


class LinkedInEngine:
    engine_id = "linkedin"

    def source_keys(self) -> list[str]:
        return ["posts", "jobs"]

    def run(self, config: dict[str, Any]) -> EngineResult:
        li_cfg = config.get("linkedin", {})
        company_url = li_cfg.get("company_url", "")
        job_query   = li_cfg.get("job_query", {})
        company_name = config.get("name", "")

        # LinkedIn requires a saved session — fail gracefully if absent
        if not _SESSION_FILE.exists():
            return EngineResult.failure(
                self.engine_id,
                f"LinkedIn session not found at {_SESSION_FILE}. "
                "Run save_session.py first.",
            )

        posts: list[dict[str, Any]] = []
        jobs: list[dict[str, Any]] = []
        errors: list[str] = []
        source_urls: list[str] = []

        # ── Posts ──────────────────────────────────────────────────────────────
        if company_url:
            source_urls.append(company_url)
            try:
                posts = scrape_posts(company_url, quantity=20)
            except LinkedInSessionError as exc:
                errors.append(f"posts: {exc}")
                print(f"[LI][ENGINE] Session error scraping posts: {exc}")
            except Exception as exc:
                errors.append(f"posts@{company_url}: {exc}")
                print(f"[LI][ENGINE] Posts scrape failed: {exc}")

        # ── Jobs ───────────────────────────────────────────────────────────────
        location = job_query.get("location", "")
        title    = job_query.get("title", "")
        quantity = int(job_query.get("quantity", 10))

        if location and title and company_name:
            try:
                jobs = scrape_jobs(
                    company=company_name,
                    location=location,
                    title=title,
                    quantity=quantity,
                )
            except Exception as exc:
                errors.append(f"jobs: {exc}")
                print(f"[LI][ENGINE] Jobs scrape failed: {exc}")

        total = len(posts) + len(jobs)
        has_some_data = total > 0
        ok = has_some_data or not errors

        return EngineResult(
            engine_id=self.engine_id,
            records={"posts": posts, "jobs": jobs},
            source_urls=source_urls,
            ok=ok,
            error="; ".join(errors) if errors and not has_some_data else None,
        )
