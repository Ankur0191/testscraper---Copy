from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from playwright.sync_api import (
    Page,
    TimeoutError as PlaywrightTimeoutError,
    sync_playwright,
)


# ============================================================
# PATHS
# ============================================================

BASE_DIR = Path(__file__).resolve().parents[1]
DEBUG_DIR = BASE_DIR / "debug" / "sources"

DEBUG_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


# ============================================================
# SETTINGS
# ============================================================

DEFAULT_TIMEOUT = 60_000
DEFAULT_WAIT_MS = 2_000
DEFAULT_RETRIES = 2

VIEWPORT = {
    "width": 1440,
    "height": 1000,
}

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 "
    "(KHTML, like Gecko) "
    "Chrome/151.0.0.0 Safari/537.36"
)


# ============================================================
# LOGGING
# ============================================================

def log(message: str) -> None:
    print(f"[WEB] {message}")


def log_error(message: str) -> None:
    print(f"[WEB][ERROR] {message}")


# ============================================================
# DEBUG UTILITIES
# ============================================================

def _safe_filename(value: str) -> str:
    value = re.sub(
        r"[^a-zA-Z0-9._-]+",
        "_",
        value,
    )

    return value[:120].strip("_") or "page"


def _save_debug_page(
    page: Page,
    name: str,
    *,
    save_screenshot: bool = True,
) -> None:
    safe_name = _safe_filename(name)

    try:
        html_path = (
            DEBUG_DIR /
            f"{safe_name}.html"
        )

        html_path.write_text(
            page.content(),
            encoding="utf-8",
        )

        log(
            f"Saved HTML: {html_path}"
        )

    except Exception as exc:
        log_error(
            f"Could not save HTML: {exc}"
        )

    if save_screenshot:
        try:
            screenshot_path = (
                DEBUG_DIR /
                f"{safe_name}.png"
            )

            page.screenshot(
                path=str(screenshot_path),
                full_page=True,
            )

            log(
                f"Saved screenshot: "
                f"{screenshot_path}"
            )

        except Exception as exc:
            log_error(
                f"Could not save screenshot: {exc}"
            )


# ============================================================
# PAGE DIAGNOSTICS
# ============================================================

def _page_text(page: Page) -> str:
    try:
        return (
            page.locator("body")
            .inner_text(timeout=5_000)
            .lower()
        )
    except Exception:
        return ""


def detect_problem_page(page: Page) -> dict[str, Any]:
    url = page.url.lower()

    title = ""

    try:
        title = page.title()
    except Exception:
        pass

    body = _page_text(page)

    problems: list[str] = []

    if "/login" in url:
        problems.append(
            "login_redirect"
        )

    if "checkpoint" in url:
        problems.append(
            "checkpoint"
        )

    problem_phrases = {
        "captcha": "captcha",
        "verify your identity": "identity_verification",
        "security verification": "security_verification",
        "unusual activity": "unusual_activity",
        "access denied": "access_denied",
        "forbidden": "forbidden",
        "temporarily unavailable": "temporarily_unavailable",
    }

    for phrase, code in problem_phrases.items():
        if phrase in body:
            problems.append(code)

    return {
        "has_problem": bool(problems),
        "problems": problems,
        "url": page.url,
        "title": title,
    }


# ============================================================
# PAGE LOAD
# ============================================================

def _wait_for_page_to_settle(
    page: Page,
) -> None:
    """
    Give JavaScript-heavy pages a chance to render.
    """

    try:
        page.wait_for_load_state(
            "domcontentloaded",
            timeout=15_000,
        )
    except Exception:
        pass

    try:
        page.wait_for_load_state(
            "networkidle",
            timeout=10_000,
        )
    except Exception:
        # Networkidle is unreliable on pages with
        # persistent analytics/WebSocket requests.
        pass

    page.wait_for_timeout(
        DEFAULT_WAIT_MS
    )


# ============================================================
# FETCH
# ============================================================

def fetch_page(
    url: str,
    *,
    headed: bool = True,
    retries: int = DEFAULT_RETRIES,
    timeout: int = DEFAULT_TIMEOUT,
    wait_ms: int = DEFAULT_WAIT_MS,
    save_debug_on_failure: bool = True,
) -> tuple[str, str]:
    """
    Open a web page with Playwright and return:

        (html, final_url)

    Features:
      - retry handling
      - browser diagnostics
      - redirects/final URL reporting
      - HTTP status reporting
      - failure screenshots/HTML
      - login/CAPTCHA/access-denied detection
    """

    if not url or not url.strip():
        raise ValueError(
            "fetch_page() received an empty URL."
        )

    url = url.strip()

    log("=" * 70)
    log("FETCH START")
    log(f"URL: {url}")
    log(f"Headed: {headed}")
    log(f"Retries: {retries}")
    log("=" * 70)

    last_error: Exception | None = None

    with sync_playwright() as p:

        for attempt in range(
            1,
            retries + 2,
        ):
            browser = None

            try:
                log(
                    f"Attempt {attempt}/"
                    f"{retries + 1}"
                )

                browser = p.chromium.launch(
                    headless=not headed,
                )

                context = browser.new_context(
                    viewport=VIEWPORT,
                    user_agent=USER_AGENT,
                    locale="en-US",
                    ignore_https_errors=False,
                )

                page = context.new_page()

                page.set_default_timeout(
                    timeout
                )

                response = page.goto(
                    url,
                    wait_until="domcontentloaded",
                    timeout=timeout,
                )

                status = (
                    response.status
                    if response
                    else None
                )

                log(
                    f"HTTP status: {status}"
                )

                log(
                    f"Final URL: {page.url}"
                )

                try:
                    log(
                        f"Title: {page.title()}"
                    )
                except Exception:
                    pass

                # Give JS-rendered content time to appear.
                if wait_ms > 0:
                    page.wait_for_timeout(
                        wait_ms
                    )

                _wait_for_page_to_settle(
                    page
                )

                diagnostics = (
                    detect_problem_page(page)
                )

                log(
                    "Diagnostics: "
                    f"{diagnostics}"
                )

                if (
                    diagnostics["has_problem"]
                ):
                    debug_name = (
                        f"problem_"
                        f"attempt_{attempt}_"
                        f"{_safe_filename(page.url)}"
                    )

                    if save_debug_on_failure:
                        _save_debug_page(
                            page,
                            debug_name,
                        )

                    problems = (
                        ", ".join(
                            diagnostics[
                                "problems"
                            ]
                        )
                    )

                    raise RuntimeError(
                        "Problem page detected: "
                        f"{problems}"
                    )

                if status is not None:
                    if status >= 500:
                        raise RuntimeError(
                            f"Server returned HTTP "
                            f"{status}"
                        )

                    if status in {
                        401,
                        403,
                        429,
                    }:
                        raise RuntimeError(
                            f"Access blocked "
                            f"with HTTP {status}"
                        )

                html = page.content()

                if not html.strip():
                    raise RuntimeError(
                        "Page returned empty HTML."
                    )

                log(
                    f"HTML size: "
                    f"{len(html):,} characters"
                )

                log("FETCH SUCCESS")
                log("=" * 70)

                return (
                    html,
                    page.url,
                )

            except (
                PlaywrightTimeoutError,
                RuntimeError,
                Exception,
            ) as exc:

                last_error = exc

                log_error(
                    f"Attempt {attempt} failed: "
                    f"{exc}"
                )

                if attempt <= retries:
                    delay = min(
                        2 ** attempt,
                        8,
                    )

                    log(
                        f"Retrying in {delay}s..."
                    )

                    time.sleep(delay)

            finally:
                if browser:
                    try:
                        browser.close()
                    except Exception:
                        pass

    raise RuntimeError(
        f"Failed to fetch URL after "
        f"{retries + 1} attempts: "
        f"{url}"
    ) from last_error


# ============================================================
# LINK EXTRACTION
# ============================================================

def extract_links(
    html: str,
    base_url: str,
) -> list[dict[str, str]]:
    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    links: list[dict[str, str]] = []
    seen: set[str] = set()

    for anchor in soup.select(
        "a[href]"
    ):
        href = anchor.get(
            "href"
        )

        text = re.sub(
            r"\s+",
            " ",
            anchor.get_text(
                " ",
                strip=True,
            ),
        ).strip()

        if not href or not text:
            continue

        absolute_url = urljoin(
            base_url,
            str(href),
        )

        if absolute_url in seen:
            continue

        # Ignore obvious non-web links.
        if absolute_url.startswith(
            (
                "javascript:",
                "mailto:",
                "tel:",
            )
        ):
            continue

        links.append(
            {
                "text": text,
                "url": absolute_url,
            }
        )

        seen.add(
            absolute_url
        )

    log(
        f"Extracted {len(links)} unique links"
    )

    return links


# ============================================================
# VISIBLE TEXT
# ============================================================

def visible_text(
    html: str,
) -> str:
    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    for tag in soup(
        [
            "script",
            "style",
            "noscript",
            "svg",
            "template",
        ]
    ):
        tag.decompose()

    text = soup.get_text(
        " ",
        strip=True,
    )

    return re.sub(
        r"\s+",
        " ",
        text,
    ).strip()