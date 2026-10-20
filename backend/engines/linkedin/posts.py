from __future__ import annotations

import re
from typing import Any
from urllib.parse import urljoin

from playwright.sync_api import Page

from .session import linkedin_context


def _clean(text: str | None) -> str | None:
    if not text:
        return None
    value = re.sub(r"\s+", " ", text).strip()
    return value or None


def _first_text(page: Page, selectors: list[str]) -> str | None:
    for selector in selectors:
        try:
            locator = page.locator(selector)
            if locator.count():
                value = _clean(locator.first.inner_text())
                if value:
                    return value
        except Exception:
            continue
    return None


def scrape_posts(
    company_url: str,
    *,
    quantity: int = 20,
    headed: bool = False,
    scrolls: int = 8,
) -> list[dict[str, Any]]:
    posts_url = company_url.rstrip("/") + "/posts/"
    results: list[dict[str, Any]] = []
    seen: set[str] = set()

    with linkedin_context(headed=headed) as (_, context):
        page = context.new_page()
        page.goto(posts_url, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_timeout(5000)

        url = page.url.lower()
        if "/login" in url or "checkpoint" in url:
            raise RuntimeError("LinkedIn session requires authentication or verification.")

        for _ in range(max(1, scrolls)):
            page.mouse.wheel(0, 1800)
            page.wait_for_timeout(1500)

        # LinkedIn DOM changes frequently. We intentionally collect post-like article
        # containers and normalize only the fields that can be identified reliably.
        cards = page.locator("main article")
        count = min(cards.count(), quantity * 3)

        for index in range(count):
            card = cards.nth(index)
            try:
                link = None
                links = card.locator("a[href]")
                for j in range(links.count()):
                    href = links.nth(j).get_attribute("href")
                    if href and "/feed/update/" in href:
                        link = urljoin(page.url, href)
                        break
                if not link or link in seen:
                    continue

                text = _clean(card.inner_text())
                if not text:
                    continue

                author = _first_text(page=card, selectors=["a[href*='/company/']", "a[href*='/in/']"])
                time_text = _first_text(card, ["time", "span[aria-label*='ago']"])

                results.append({
                    "url": link.split("?")[0],
                    "author": author,
                    "published": time_text,
                    "text": text,
                })
                seen.add(link)

                if len(results) >= quantity:
                    break
            except Exception:
                continue

    return results
