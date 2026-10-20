from __future__ import annotations

from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any

from bs4 import BeautifulSoup

from sources.website import fetch_page


def _norm(text: str | None) -> str | None:
    if not text:
        return None
    value = " ".join(text.split())
    return value or None


def _classify(kind: str) -> str:
    if kind == "acquisitions":
        return "acquisition"
    if kind == "announcements":
        return "announcement"
    return "news"


def scrape_listing(url: str, *, kind: str = "news", quantity: int = 50) -> list[dict[str, Any]]:
    html, final_url = fetch_page(url)
    soup = BeautifulSoup(html, "html.parser")
    found: OrderedDict[str, dict[str, Any]] = OrderedDict()

    selectors = [
        "article",
        "li",
        "div[class*='news']",
        "div[class*='article']",
        "div[class*='press']",
        "div[class*='card']",
    ]

    for selector in selectors:
        for node in soup.select(selector):
            link = node.find("a", href=True)
            if not link:
                continue
            title = _norm(link.get_text(" ", strip=True))
            href = link.get("href")
            if not title or not href:
                continue
            absolute = href if href.startswith("http") else __import__("urllib.parse", fromlist=["urljoin"]).urljoin(final_url, href)
            if absolute in found:
                continue
            text = _norm(node.get_text(" ", strip=True))
            found[absolute] = {
                "title": title,
                "url": absolute,
                "source_url": url,
                "category": _classify(kind),
                "published_at": None,
                "summary": text if text and text != title else None,
                "scraped_at": datetime.now(timezone.utc).isoformat(),
            }
            if len(found) >= quantity:
                break
        if len(found) >= quantity:
            break

    return list(found.values())[:quantity]
