from __future__ import annotations

from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from playwright.sync_api import BrowserContext, Playwright, sync_playwright

BASE_DIR = Path(__file__).resolve().parents[2]
STATE_FILE = BASE_DIR / "storage" / "session" / "linkedin_state.json"


class LinkedInSessionError(RuntimeError):
    pass


@contextmanager
def linkedin_context(*, headed: bool = False) -> Iterator[tuple[Playwright, BrowserContext]]:
    if not STATE_FILE.exists():
        raise LinkedInSessionError(
            f"LinkedIn session not found at {STATE_FILE}. Run save_session.py first."
        )

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not headed)
        context = browser.new_context(
            storage_state=str(STATE_FILE),
            viewport={"width": 1440, "height": 1000},
            locale="en-US",
        )
        try:
            yield p, context
        finally:
            context.close()
            browser.close()
