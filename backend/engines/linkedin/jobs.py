from __future__ import annotations

import asyncio
import contextlib
import json
import random
import re
import stat
import time
from dataclasses import dataclass
from typing import Optional
from urllib.parse import parse_qs, urlparse

from playwright.async_api import (
    Browser,
    BrowserContext,
    Page,
    Playwright,
    TimeoutError as PlaywrightTimeoutError,
    async_playwright,
)

from .config import Config
from .logging_setup import log, new_run_id


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

KNOWN_SECTION_HEADERS = [
    "about the job",
    "responsibilities",
    "what you'll do",
    "what you’ll do",
    "key responsibilities",
    "job responsibilities",
    "requirements",
    "qualifications",
    "basic qualifications",
    "minimum qualifications",
    "preferred qualifications",
    "preferred skills",
    "eligibility",
    "eligibility criteria",
    "skills",
]

EXPERIENCE_PATTERNS = [
    r"(?:minimum|min)\s+(?:of\s+)?([0-9]+(?:\s*[-–]\s*[0-9]+)?\+?)\s*(?:years?|yrs?)",
    r"([0-9]+(?:\s*[-–]\s*[0-9]+)?\+?)\s*(?:years?|yrs?)\s+(?:of\s+)?experience",
    r"experience\s*[:\-]\s*([0-9]+(?:\s*[-–]\s*[0-9]+)?\+?)\s*(?:years?|yrs?)",
    r"([0-9]+\+)\s*(?:years?|yrs?)",
]

_EMPLOYMENT_TYPES = [
    "Full-time",
    "Part-time",
    "Contract",
    "Temporary",
    "Internship",
    "Volunteer",
    "Other",
]

_ARRANGEMENTS = ["On-site", "Hybrid", "Remote"]

_LOCATION_HINTS = [
    "india", "united states", "united kingdom", "canada", "france", "germany",
    "singapore", "australia", "mumbai", "delhi", "bengaluru", "bangalore",
    "gurugram", "gurgaon", "noida", "kolkata", "chennai", "hyderabad", "pune",
    "remote", "hybrid", "new york", "london", "paris",
]

_JOB_CARD_SELECTORS = [
    "li.jobs-search-results__list-item",
    "li.scaffold-layout__list-item",
    "div[data-occludable-job-id]",
    "li[data-occludable-job-id]",
    "div[data-job-id]",
    "li[data-job-id]",
]

_RESULTS_CONTAINER_SELECTORS = [
    ".jobs-search-results-list",
    ".jobs-search-results-list__container",
    ".scaffold-layout__list-container",
    ".scaffold-layout__list",
    ".jobs-search-results",
]

# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------


def _safe_name(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]+", "_", value).strip("_")[:80] or "value"


def _clean_lines(text: str) -> list[str]:
    return [line.strip() for line in text.splitlines() if line.strip()]


def _normalize_header(line: str) -> str:
    return re.sub(r"\s+", " ", line.strip().lower().rstrip(":")).strip()


def _normalize_company(value: str) -> str:
    value = re.sub(r"\s+", " ", value or "").strip().lower()
    value = re.sub(r"\b(incorporated|inc|ltd|limited|llc|corp|corporation|co)\.?\b", "", value)
    return re.sub(r"[^a-z0-9]+", "", value)


def _company_matches(requested: str, actual: str) -> bool:
    a = _normalize_company(requested)
    b = _normalize_company(actual)
    return bool(a and b and (a in b or b in a))


def _schema_location_text(value):
    if isinstance(value, str) and value.strip():
        return re.sub(r"\s+", " ", value).strip()
    if isinstance(value, dict):
        for key in ("name", "@value", "value"):
            result = _schema_location_text(value.get(key))
            if result:
                return result
    return None


def _format_schema_location(value):
    if isinstance(value, list):
        for item in value:
            result = _format_schema_location(item)
            if result:
                return result
        return None
    if not isinstance(value, dict):
        return _schema_location_text(value)

    address = value.get("address") or value
    if isinstance(address, str):
        return _schema_location_text(address)
    if not isinstance(address, dict):
        return None

    locality = _schema_location_text(address.get("addressLocality") or address.get("locality"))
    region = _schema_location_text(address.get("addressRegion") or address.get("region"))
    country = _schema_location_text(address.get("addressCountry") or address.get("country"))
    country_map = {
        "IN": "India", "IND": "India", "CN": "China", "CHN": "China",
        "US": "United States", "USA": "United States",
        "GB": "United Kingdom", "UK": "United Kingdom",
        "SG": "Singapore", "SGP": "Singapore",
        "CA": "Canada", "CAN": "Canada", "AU": "Australia", "AUS": "Australia",
    }
    if country:
        country = country_map.get(country.upper(), country)

    parts = []
    for part in (locality, region, country):
        if part and not any(part.casefold() == current.casefold() or part.casefold() in current.casefold() for current in parts):
            parts.append(part)
    return ", ".join(parts) if parts else None


def _find_jobposting_location(value):
    if isinstance(value, list):
        for item in value:
            result = _find_jobposting_location(item)
            if result:
                return result
        return None
    if not isinstance(value, dict):
        return None

    schema_type = value.get("@type")
    types = schema_type if isinstance(schema_type, list) else [schema_type]
    if any(str(item).casefold() == "jobposting" for item in types if item):
        location = _format_schema_location(value.get("jobLocation"))
        if location:
            return location

    for key, child in value.items():
        if key != "jobLocation":
            result = _find_jobposting_location(child)
            if result:
                return result
    return None


async def _extract_location_from_jsonld(page: Page):
    try:
        scripts = await page.locator("script[type='application/ld+json']").all_inner_texts()
    except Exception:
        return None
    for script in scripts:
        try:
            parsed = json.loads(script)
        except (TypeError, ValueError):
            continue
        location = _find_jobposting_location(parsed)
        if location:
            return location
    return None


def _extract_location_from_metadata(text: str, title: str, company: str):
    """Extract geography from a job's top-card metadata without using the search filter."""
    candidates = []
    for line in _clean_lines((text or "").replace("•", "\n").replace("·", "\n")):
        for part in re.split(r"\s*(?:·|•|\||\u2022)\s*", line):
            candidate = re.sub(r"\s+", " ", part).strip(" ,")
            low = candidate.casefold()
            if not candidate or low in {title.strip().casefold(), company.strip().casefold()}:
                continue
            if any(low == item.casefold() for item in _EMPLOYMENT_TYPES + _ARRANGEMENTS):
                continue
            if re.search(r"\b(?:minute|hour|day|week|month|year)s?\s+ago\b|people clicked apply|applicants", low):
                continue
            candidates.append(candidate)

    geography = re.compile(
        r"\b(?:india|china|united states|united kingdom|canada|australia|singapore|"
        r"germany|france|switzerland|united arab emirates|telangana|maharashtra|"
        r"karnataka|tamil nadu|gujarat|haryana|hyderabad|mumbai|delhi|bengaluru|"
        r"bangalore|pune|gurugram|gurgaon|noida|chennai|kolkata|secunderabad)\b",
        re.I,
    )
    for candidate in candidates:
        if geography.search(candidate):
            return candidate, "high"
    return (candidates[0], "medium") if candidates else (None, "none")


async def _extract_location_from_page_metadata(page: Page, title: str, company: str, fallback: str = ""):
    selectors = [
        "[data-test-job-location]",
        "[data-testid*='job-location' i]",
        ".job-details-jobs-unified-top-card__subtitle",
        ".job-details-jobs-unified-top-card__primary-description-without-tagline",
        ".job-details-jobs-unified-top-card__primary-description",
        ".job-details-jobs-unified-top-card__primary-description-container",
        "[class*='jobs-unified-top-card'] [class*='location']",
    ]
    best = (None, "none")
    for selector in selectors:
        try:
            elements = page.locator(selector)
            for index in range(min(await elements.count(), 8)):
                element = elements.nth(index)
                if not await element.is_visible():
                    continue
                text = re.sub(r"\s+", " ", (await element.inner_text()).strip())
                if not text:
                    continue
                location, confidence = _extract_location_from_metadata(text, title, company)
                if location and confidence == "high":
                    return location, confidence
                if location and best[0] is None:
                    best = (location, confidence)
        except Exception:
            continue
    if fallback:
        location, confidence = _extract_location_from_metadata(fallback, title, company)
        if location and (confidence == "high" or best[0] is None):
            return location, confidence
    return best


async def jitter_sleep(cfg: Config, factor: float = 1.0) -> None:
    ms = random.uniform(cfg.min_delay_ms, cfg.max_delay_ms) * factor
    await asyncio.sleep(ms / 1000)


def warn_if_state_file_insecure(cfg: Config) -> None:
    try:
        mode = cfg.state_file.stat().st_mode
        if mode & (stat.S_IRWXG | stat.S_IRWXO):
            log.warning(
                f"{cfg.state_file} is readable by group/other. This file holds a live "
                "LinkedIn session — chmod 600 it and keep it out of version control."
            )
    except Exception:
        pass


def _cleanup_debug(cfg: Config) -> None:
    if not cfg.debug_mode:
        return
    try:
        cfg.debug_dir.mkdir(parents=True, exist_ok=True)
        files = sorted(cfg.debug_dir.glob("*"), key=lambda p: p.stat().st_mtime, reverse=True)
        for stale in files[cfg.debug_retain:]:
            with contextlib.suppress(Exception):
                stale.unlink(missing_ok=True)
    except Exception:
        pass


async def capture_debug(page: Page, name: str, cfg: Config) -> None:
    if not cfg.debug_mode:
        return

    cfg.debug_dir.mkdir(parents=True, exist_ok=True)
    stamp = int(time.time() * 1000)
    safe = _safe_name(name)
    png = cfg.debug_dir / f"{stamp}_{safe}.png"
    html = cfg.debug_dir / f"{stamp}_{safe}.html"

    try:
        await page.screenshot(path=str(png), full_page=True)
        log.error(f"DEBUG SCREENSHOT: {png.resolve()}")
    except Exception as exc:
        log.error(f"DEBUG SCREENSHOT FAILED: {exc}")

    try:
        html.write_text(await page.content(), encoding="utf-8")
        log.error(f"DEBUG HTML: {html.resolve()}")
    except Exception as exc:
        log.error(f"DEBUG HTML FAILED: {exc}")

    _cleanup_debug(cfg)
    log.error(f"DEBUG ARTIFACTS READY: {name}")


async def capture_location_diagnostics(page: Page, location: str, cfg: Config) -> None:
    if not cfg.debug_mode:
        return

    try:
        inputs = page.locator("input:visible")
        count = await inputs.count()
        rows = []
        for i in range(min(count, 50)):
            el = inputs.nth(i)
            rows.append(
                f"input[{i}] placeholder={await el.get_attribute('placeholder')!r} "
                f"aria={await el.get_attribute('aria-label')!r} "
                f"name={await el.get_attribute('name')!r} "
                f"id={await el.get_attribute('id')!r}"
            )
        log.error("DEBUG LOCATION INPUTS:\n" + ("\n".join(rows) if rows else "<none>"))
    except Exception as exc:
        log.error(f"DEBUG LOCATION INPUT INSPECTION FAILED: {exc}")

    await capture_debug(page, f"location_{_safe_name(location)}_diagnostic", cfg)


# ---------------------------------------------------------------------------
# Page / overlay helpers
# ---------------------------------------------------------------------------

async def detect_problem_page(page: Page) -> None:
    url = page.url.lower()
    if "/login" in url:
        raise RuntimeError("LinkedIn redirected to login. The session is likely expired/invalid.")
    if "checkpoint" in url:
        raise RuntimeError("LinkedIn opened a verification/checkpoint page. Human action is required.")

    try:
        body = (await page.locator("body").inner_text()).lower()
    except Exception:
        return

    for phrase in ("verify your identity", "security verification", "unusual activity", "captcha", "confirm you're not a robot"):
        if phrase in body:
            raise RuntimeError(f"LinkedIn appears to be showing a verification page: '{phrase}'.")


async def dismiss_linkedin_overlays(page: Page, cfg: Config) -> bool:
    """Dismiss only visible overlays that can block page interaction."""
    dismissed = False

    signal_re = re.compile(
        r"affiliated pages|related pages|suggested pages|you may also be interested|people also viewed|",
        re.I,
    )
    # Remove the accidental broad empty alternative; keep explicit signals.
    signal_re = re.compile(
        r"affiliated pages|related pages|suggested pages|you may also be interested|people also viewed",
        re.I,
    )

    # Strong signal: text inside a dialog/modal.
    try:
        signals = page.get_by_text(signal_re)
        for i in range(min(await signals.count(), 30)):
            signal = signals.nth(i)
            if not await signal.is_visible():
                continue

            ancestors = signal.locator(
                "xpath=ancestor::*[@role='dialog' or contains(@class,'artdeco-modal') or contains(@class,'modal')]"
            )
            if not await ancestors.count():
                continue

            dialog = ancestors.first
            close_buttons = dialog.locator(
                "button[aria-label*='close' i], button[title*='close' i], "
                "[data-test-modal-close-btn], .artdeco-modal__dismiss"
            )

            for j in range(min(await close_buttons.count(), 10)):
                button = close_buttons.nth(j)
                if not await button.is_visible():
                    continue
                try:
                    await button.click(timeout=3000)
                except Exception:
                    with contextlib.suppress(Exception):
                        await button.evaluate("el => el.click()")
                log.info("Dismissed LinkedIn affiliated-pages/obstructing overlay.")
                dismissed = True
                break

            if dismissed:
                break
    except Exception as exc:
        log.debug(f"Overlay signal scan failed: {exc}")

    # Generic visible dialog fallback.
    if not dismissed:
        try:
            dialogs = page.locator("[role='dialog']:visible, .artdeco-modal:visible")
            for i in range(min(await dialogs.count(), 10)):
                dialog = dialogs.nth(i)
                close_buttons = dialog.locator(
                    "button[aria-label*='close' i], button[title*='close' i], "
                    "[data-test-modal-close-btn], .artdeco-modal__dismiss"
                )
                for j in range(min(await close_buttons.count(), 10)):
                    button = close_buttons.nth(j)
                    if not await button.is_visible():
                        continue
                    try:
                        await button.click(timeout=3000)
                    except Exception:
                        with contextlib.suppress(Exception):
                            await button.evaluate("el => el.click()")
                    log.info("Dismissed visible LinkedIn dialog.")
                    dismissed = True
                    break
                if dismissed:
                    break
        except Exception as exc:
            log.debug(f"Generic dialog dismissal failed: {exc}")

    if dismissed:
        await jitter_sleep(cfg, factor=0.25)

    return dismissed


async def _navigate(page: Page, url: str, cfg: Config):
    for attempt in range(1, cfg.max_retries + 1):
        try:
            return await page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=cfg.nav_timeout_ms,
            )
        except PlaywrightTimeoutError:
            if attempt >= cfg.max_retries:
                raise
            delay = (cfg.retry_base_delay_ms / 1000) * (2 ** (attempt - 1))
            delay += random.uniform(0, delay * 0.3)
            log.warning(
                f"Navigation to {url} timed out (attempt {attempt}/{cfg.max_retries}); "
                f"retrying in {delay:.1f}s"
            )
            await asyncio.sleep(delay)


# ---------------------------------------------------------------------------
# Company page -> jobs page
# ---------------------------------------------------------------------------

async def find_show_all_jobs_link(page: Page):
    """Find the COMPANY-PAGE jobs CTA, specifically 'Show all jobs'.

    Do not match generic 'Show all' links because LinkedIn can render those
    in sidebars such as Affiliated pages / People also viewed.
    """
    exact_patterns = [
        re.compile(r"^\s*show\s+all\s+jobs(?:\s*[→>])?\s*$", re.I),
        re.compile(r"^\s*see\s+all\s+jobs(?:\s*[→>])?\s*$", re.I),
    ]

    # Prefer anchors/buttons because the CTA in the screenshot is a link-like
    # element at the bottom of the Recently posted jobs card.
    for selector in ("a", "button"):
        try:
            locator = page.locator(selector)
            candidates = []
            for i in range(min(await locator.count(), 500)):
                el = locator.nth(i)
                if not await el.is_visible():
                    continue
                text = re.sub(r"\s+", " ", (await el.inner_text()).strip())
                if not any(p.fullmatch(text) for p in exact_patterns):
                    continue
                box = await el.bounding_box()
                if box:
                    candidates.append((box["y"], box["x"], el, text))
            if candidates:
                candidates.sort(key=lambda x: (x[0], x[1]))
                chosen = candidates[0]
                log.debug(f"Found exact company jobs CTA: {chosen[3]!r} at x={chosen[1]:.0f}, y={chosen[0]:.0f}")
                return chosen[2]
        except Exception:
            pass

    # Text fallback, but ONLY for 'Show all jobs', never generic 'Show all'.
    for pattern in exact_patterns:
        try:
            locator = page.get_by_text(pattern)
            candidates = []
            for i in range(min(await locator.count(), 100)):
                el = locator.nth(i)
                if not await el.is_visible():
                    continue
                box = await el.bounding_box()
                if box:
                    candidates.append((box["y"], box["x"], el))
            if candidates:
                candidates.sort(key=lambda x: (x[0], x[1]))
                return candidates[0][2]
        except Exception:
            pass

    return None


async def _location_already_applied(page: Page, location: str) -> bool:
    """Return True only when the requested location is visibly active."""
    target = re.sub(r"\s+", " ", location.strip()).lower()
    if not target:
        return True

    # URL evidence.
    try:
        parsed = urlparse(page.url)
        params = parse_qs(parsed.query)
        for key, values in params.items():
            key_l = key.lower()
            if key_l in {"location", "locations", "geoquery", "geoId".lower()}:
                for value in values:
                    text = re.sub(r"[_\-]+", " ", str(value)).strip().lower()
                    if target == text or target in text:
                        return True
    except Exception:
        pass

    # The results header in the supplied screenshot is '18 results' + 'India'.
    try:
        body = await page.locator("body").inner_text()
        lines = _clean_lines(body)
        for i, line in enumerate(lines[:120]):
            normalized = re.sub(r"\s+", " ", line).strip().lower()
            if re.search(r"^\d+[\d,]*\s+results$", normalized):
                if i + 1 < len(lines):
                    if re.sub(r"\s+", " ", lines[i + 1]).strip().lower() == target:
                        return True
        header_pattern = re.compile(
            rf"^\s*\d+[\d,]*\s+results\s*$",
            re.I,
        )
        for i, line in enumerate(lines[:80]):
            if header_pattern.match(line) and i + 1 < len(lines):
                if lines[i + 1].strip().lower() == target:
                    return True
    except Exception:
        pass

    # Exact visible text near the results header.
    try:
        candidates = page.get_by_text(location, exact=True)
        for i in range(min(await candidates.count(), 100)):
            el = candidates.nth(i)
            if not await el.is_visible():
                continue
            box = await el.bounding_box()
            if box and box["y"] < 280 and box["x"] < 650:
                return True
    except Exception:
        pass

    return False


async def _prepare_results_page(
    page: Page,
    cfg: Config,
    company_jobs_url: str,
    location: str,
    debug_prefix: str,
) -> None:
    """Open the real ALL-JOBS page, then apply location, then scrape."""
    log.info(f"Opening company jobs page for location: {location or '[default]'}")

    await _navigate(page, company_jobs_url, cfg)
    await jitter_sleep(cfg)
    await detect_problem_page(page)

    # Company page can contain a blocking Affiliated pages overlay.
    for _ in range(4):
        await dismiss_linkedin_overlays(page, cfg)
        await jitter_sleep(cfg, factor=0.2)

    # IMPORTANT: only click the exact company 'Show all jobs' CTA.
    show_all_jobs = None
    for i in range(40):
        await dismiss_linkedin_overlays(page, cfg)
        show_all_jobs = await find_show_all_jobs_link(page)
        if show_all_jobs:
            log.info(f"Found company-page 'Show all jobs' CTA after {i} polling cycles.")
            break

        # Small page scroll is only to bring the Recently posted jobs section
        # into view. We do not use a generic 'Show all' fallback.
        try:
            await page.mouse.move(500, 650)
            await page.mouse.wheel(0, 650)
        except Exception:
            pass
        await jitter_sleep(cfg, factor=0.3)

    if not show_all_jobs:
        await capture_debug(page, f"{debug_prefix}_no_show_all_jobs", cfg)
        raise RuntimeError("Could not find the exact 'Show all jobs' CTA on the company page.")

    await dismiss_linkedin_overlays(page, cfg)
    with contextlib.suppress(Exception):
        await show_all_jobs.scroll_into_view_if_needed()

    before_url = page.url
    clicked = False
    try:
        await show_all_jobs.click(timeout=10000)
        clicked = True
    except Exception as exc:
        log.debug(f"Normal 'Show all jobs' click failed: {exc}")
        with contextlib.suppress(Exception):
            await show_all_jobs.evaluate("el => el.click()")
            clicked = True

    if not clicked:
        await capture_debug(page, f"{debug_prefix}_show_all_jobs_click_failed", cfg)
        raise RuntimeError("Could not click 'Show all jobs'.")

    # Wait until navigation/filtering actually reaches the ALL-JOBS search page.
    try:
        await page.wait_for_url(re.compile(r"linkedin\.com/jobs/", re.I), timeout=20000)
    except PlaywrightTimeoutError:
        log.debug("Jobs search URL wait timed out; checking the current page anyway.")

    for _ in range(10):
        await jitter_sleep(cfg, factor=0.4)
        if "/jobs/" in page.url.lower() or page.url != before_url:
            break

    await detect_problem_page(page)

    if "/jobs/" not in page.url.lower():
        await capture_debug(page, f"{debug_prefix}_not_all_jobs_page", cfg)
        raise RuntimeError(f"'Show all jobs' did not open LinkedIn jobs search. Current URL: {page.url}")

    log.info(f"Reached LinkedIn ALL-JOBS results page: {page.url}")

    # Only now inspect/apply location.
    if location:
        await dismiss_linkedin_overlays(page, cfg)

        if await _location_already_applied(page, location):
            log.info(f"Location '{location}' is already active on the ALL-JOBS page; no picker action needed.")
        else:
            log.info(f"Location '{location}' is not active; opening the location filter.")
            if not await select_linkedin_location(page, location, cfg):
                await capture_debug(page, f"{debug_prefix}_location_{_safe_name(location)}", cfg)
                raise RuntimeError(f"Could not select LinkedIn location: {location}")

            # A location selection should cause LinkedIn to update/reload the
            # results. Wait for the active-location indicator to become visible.
            for _ in range(20):
                await jitter_sleep(cfg, factor=0.35)
                if await _location_already_applied(page, location):
                    break

            if not await _location_already_applied(page, location):
                await capture_debug(page, f"{debug_prefix}_location_not_applied_{_safe_name(location)}", cfg)
                raise RuntimeError(f"LinkedIn did not visibly apply location: {location}")

            log.info(f"Location filter applied and results page updated: {location}")

    await dismiss_linkedin_overlays(page, cfg)


# ---------------------------------------------------------------------------
# Job ID extraction and scrolling
# ---------------------------------------------------------------------------

async def extract_job_ids_from_search_url(url: str) -> list[str]:
    """Extract every job id LinkedIn exposes directly in the landing URL."""
    parsed = urlparse(url)
    params = parse_qs(parsed.query)
    ids: list[str] = []

    current_job_id = params.get("currentJobId", [None])[0]
    if current_job_id:
        ids.append(str(current_job_id))

    for value in params.get("originToLandingJobPostings", []):
        for job_id in value.split(","):
            job_id = job_id.strip()
            if job_id and job_id not in ids:
                ids.append(job_id)

    return ids


async def extract_job_ids_from_page(page: Page) -> list[str]:
    """Harvest IDs from links and LinkedIn job-card data attributes."""
    ids: list[str] = []

    def add(value: object) -> None:
        if value is None:
            return
        match = re.search(r"(?:/jobs/view/)?(\d{6,})", str(value))
        if match:
            job_id = match.group(1)
            if job_id not in ids:
                ids.append(job_id)

    # Direct job links.
    try:
        links = page.locator("a[href*='/jobs/view/']")
        for i in range(min(await links.count(), 300)):
            with contextlib.suppress(Exception):
                add(await links.nth(i).get_attribute("href"))
    except Exception:
        pass

    # Job cards and their useful attributes.
    for selector in _JOB_CARD_SELECTORS:
        try:
            cards = page.locator(selector)
            for i in range(min(await cards.count(), 300)):
                card = cards.nth(i)
                if not await card.is_visible():
                    continue

                for attr in (
                    "data-job-id",
                    "data-occludable-job-id",
                    "data-view-name",
                    "data-entity-urn",
                ):
                    with contextlib.suppress(Exception):
                        add(await card.get_attribute(attr))

                with contextlib.suppress(Exception):
                    nested = card.locator("a[href*='/jobs/view/']")
                    for j in range(min(await nested.count(), 10)):
                        add(await nested.nth(j).get_attribute("href"))
        except Exception:
            continue

    return ids


async def extract_reported_result_count(page: Page) -> Optional[int]:
    """Read LinkedIn's visible '<N> results' count when available."""
    try:
        body = await page.locator("body").inner_text()
    except Exception:
        return None

    patterns = [
        re.compile(r"(?m)^\s*([\d,]+)\s+results\s*$", re.I),
        re.compile(r"\b([\d,]+)\s+results\b", re.I),
    ]

    for pattern in patterns:
        match = pattern.search(body)
        if match:
            try:
                return int(match.group(1).replace(",", ""))
            except ValueError:
                pass

    return None


async def _visible_job_card_snapshot(page: Page) -> dict:
    """Return diagnostics for the currently rendered job cards."""
    try:
        return await page.evaluate(
            """() => {
                const selectors = [
                    'li.jobs-search-results__list-item',
                    'li.scaffold-layout__list-item',
                    '[data-occludable-job-id]',
                    '[data-job-id]'
                ];
                let cards = [];
                for (const selector of selectors) {
                    try {
                        cards = Array.from(document.querySelectorAll(selector))
                            .filter(el => {
                                const r = el.getBoundingClientRect();
                                return r.width > 0 && r.height > 0;
                            });
                        if (cards.length) break;
                    } catch (_) {}
                }

                const ids = [];
                for (const card of cards) {
                    const values = [
                        card.getAttribute('data-job-id'),
                        card.getAttribute('data-occludable-job-id'),
                        card.getAttribute('data-view-name'),
                        card.getAttribute('data-entity-urn')
                    ];
                    const links = Array.from(card.querySelectorAll('a[href*="/jobs/view/"]'))
                        .map(a => a.getAttribute('href'));
                    values.push(...links);
                    for (const value of values) {
                        if (!value) continue;
                        const m = String(value).match(/(?:\\/jobs\\/view\\/)?(\\d{6,})/);
                        if (m && !ids.includes(m[1])) ids.push(m[1]);
                    }
                }

                return {
                    cardCount: cards.length,
                    ids,
                    cards: cards.slice(0, 20).map(card => ({
                        text: (card.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 260),
                        rect: (() => { const r = card.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()
                    }))
                };
            }"""
        )
    except Exception:
        return {"cardCount": 0, "ids": [], "cards": []}


async def _scroll_left_results_pane(page: Page) -> dict:
    """Scroll the actual LEFT jobs list; never intentionally scroll the detail pane."""
    # First preference: known LinkedIn result-list containers.
    for selector in _RESULTS_CONTAINER_SELECTORS:
        try:
            locator = page.locator(selector)
            for i in range(min(await locator.count(), 20)):
                el = locator.nth(i)
                if not await el.is_visible():
                    continue

                metrics = await el.evaluate(
                    """el => {
                        const r = el.getBoundingClientRect();
                        const before = el.scrollTop;
                        const canScroll = el.scrollHeight > el.clientHeight + 80;
                        if (!canScroll) return {
                            ok:false, reason:'not-scrollable', x:r.x, y:r.y,
                            width:r.width, height:r.height,
                            before, after:before,
                            scrollHeight:el.scrollHeight, clientHeight:el.clientHeight
                        };
                        const amount = Math.max(450, Math.floor(el.clientHeight * 0.72));
                        el.scrollTop = Math.min(before + amount, el.scrollHeight);
                        el.dispatchEvent(new Event('scroll', {bubbles:true}));
                        return {
                            ok:true, method:'selector', before, after:el.scrollTop,
                            scrollHeight:el.scrollHeight, clientHeight:el.clientHeight,
                            x:r.x, y:r.y, width:r.width, height:r.height
                        };
                    }"""
                )

                if metrics.get("ok") and metrics.get("x", 9999) < 700:
                    return metrics | {"selector": selector}
        except Exception as exc:
            log.debug(f"Results-pane selector failed {selector}: {exc}")

    # DOM fallback: find the scrollable ancestor of a visible job card.
    try:
        result = await page.evaluate(
            """() => {
                const card = document.querySelector(
                    'li.jobs-search-results__list-item, li.scaffold-layout__list-item, [data-occludable-job-id], [data-job-id]'
                );
                if (!card) return {ok:false, reason:'no-visible-job-card'};

                let p = card.parentElement;
                for (let depth = 0; depth < 12 && p; depth++, p = p.parentElement) {
                    const style = getComputedStyle(p);
                    const r = p.getBoundingClientRect();
                    if (r.width <= 0 || r.height <= 0 || r.x >= 700) continue;
                    if (p.scrollHeight <= p.clientHeight + 80) continue;
                    if (!['auto','scroll'].includes(style.overflowY)) continue;

                    const before = p.scrollTop;
                    const amount = Math.max(450, Math.floor(p.clientHeight * 0.72));
                    p.scrollTop = Math.min(before + amount, p.scrollHeight);
                    p.dispatchEvent(new Event('scroll', {bubbles:true}));
                    return {
                        ok:true, method:'card-ancestor', before, after:p.scrollTop,
                        scrollHeight:p.scrollHeight, clientHeight:p.clientHeight,
                        x:r.x, y:r.y, width:r.width, height:r.height
                    };
                }
                return {ok:false, reason:'no-left-scrollable-ancestor'};
            }"""
        )
        if result.get("ok"):
            return result
    except Exception as exc:
        log.debug(f"DOM results-pane scroll failed: {exc}")

    # Final fallback: cursor over the left list, not the detail pane.
    try:
        await page.mouse.move(360, 650)
        await page.mouse.wheel(0, 900)
        return {"ok": True, "method": "mouse-wheel-left-pane"}
    except Exception as exc:
        return {"ok": False, "reason": str(exc)}


async def _wait_for_new_job_cards(
    page: Page,
    previous_ids: set[str],
    previous_scroll_signature: tuple,
    timeout_s: float = 4.0,
) -> tuple[bool, dict]:
    """Wait briefly for LinkedIn lazy/virtualized job cards to change."""
    deadline = time.monotonic() + timeout_s
    last = await _visible_job_card_snapshot(page)

    while time.monotonic() < deadline:
        await asyncio.sleep(0.35)
        snapshot = await _visible_job_card_snapshot(page)
        ids = set(snapshot.get("ids", []))
        sig = tuple(
            sorted(
                (
                    c.get("text", "")[:80],
                    round(c.get("rect", {}).get("y", 0)),
                )
                for c in snapshot.get("cards", [])
            )
        )
        if ids - previous_ids or sig != previous_scroll_signature:
            return True, snapshot
        last = snapshot

    return False, last


async def collect_job_ids_from_results(
    page: Page,
    cfg: Config,
    target: int,
) -> list[str]:
    """
    Collect job IDs using three complementary sources:

      1. IDs already present in the LinkedIn search URL.
      2. IDs on currently rendered job cards.
      3. IDs revealed as the LEFT results pane is scrolled.

    LinkedIn's reported result count is used as the primary exhaustion signal
    when it is available. The configured candidate multiplier remains the cap.
    """
    hard_cap = max(
        target * max(cfg.candidate_multiplier, 1),
        target,
    )

    all_ids: list[str] = []
    seen: set[str] = set()

    def add_many(values: list[str]) -> int:
        before = len(all_ids)
        for job_id in values:
            if job_id and job_id not in seen:
                seen.add(job_id)
                all_ids.append(job_id)
                if len(all_ids) >= hard_cap:
                    break
        return len(all_ids) - before

    reported_count = await extract_reported_result_count(page)
    log.info(
        f"LinkedIn reported result count: "
        f"{reported_count if reported_count is not None else 'unknown'}"
    )

    # Layer 1: the old script's URL-ID extraction.
    url_ids = await extract_job_ids_from_search_url(page.url)
    added = add_many(url_ids)
    log.info(
        f"JOB DISCOVERY URL: found={len(url_ids)} added={added} "
        f"unique_total={len(all_ids)}"
    )

    await dismiss_linkedin_overlays(page, cfg)

    # Layer 2: whatever cards are currently rendered.
    initial_snapshot = await _visible_job_card_snapshot(page)
    card_ids = list(initial_snapshot.get("ids", []))
    added = add_many(card_ids)
    log.info(
        f"JOB DISCOVERY DOM initial: cards={initial_snapshot.get('cardCount', 0)} "
        f"visible_ids={len(card_ids)} added={added} unique_total={len(all_ids)}"
    )

    if len(all_ids) >= hard_cap:
        return all_ids[:hard_cap]

    # If LinkedIn only exposes 10 IDs in the URL and reports 18 results, keep
    # traversing the left pane until we reach 18 (or the candidate cap).
    target_discovery = reported_count or hard_cap
    target_discovery = min(target_discovery, hard_cap)

    stagnant_rounds = 0
    last_container_signature = None

    for scroll_index in range(1, cfg.max_scrolls + 1):
        if len(all_ids) >= target_discovery:
            log.info(
                f"JOB DISCOVERY TARGET REACHED: {len(all_ids)} IDs "
                f"for reported_target={target_discovery}."
            )
            break

        previous_ids = set(all_ids)
        before_snapshot = await _visible_job_card_snapshot(page)
        before_cards = before_snapshot.get("cards", [])
        before_signature = tuple(
            sorted(
                (
                    c.get("text", "")[:80],
                    round(c.get("rect", {}).get("y", 0)),
                )
                for c in before_cards
            )
        )

        scroll_result = await _scroll_left_results_pane(page)
        log.debug(
            f"RESULTS SCROLL {scroll_index}: {scroll_result}"
        )

        changed, after_wait_snapshot = await _wait_for_new_job_cards(
            page,
            previous_ids,
            before_signature,
            timeout_s=4.0,
        )

        current_ids = list(after_wait_snapshot.get("ids", []))
        added = add_many(current_ids)

        log.info(
            f"JOB DISCOVERY scroll-{scroll_index}: "
            f"cards={after_wait_snapshot.get('cardCount', 0)} "
            f"visible_ids={len(current_ids)} added={added} "
            f"unique_total={len(all_ids)} changed={changed}"
        )

        # Also re-read the URL because LinkedIn may update query state while
        # navigating/filtering; this costs little and recovers IDs exposed there.
        refreshed_url_ids = await extract_job_ids_from_search_url(page.url)
        url_added = add_many(refreshed_url_ids)
        if url_added:
            log.info(
                f"JOB DISCOVERY URL refresh: added={url_added} "
                f"unique_total={len(all_ids)}"
            )

        # Detect genuine lack of movement using both cards and scroll metrics.
        container_signature = (
            tuple(current_ids[-10:]),
            scroll_result.get("after"),
            scroll_result.get("scrollHeight"),
        )

        if added == 0 and url_added == 0 and container_signature == last_container_signature:
            stagnant_rounds += 1
        else:
            stagnant_rounds = 0

        last_container_signature = container_signature

        # One extra late-render check before considering a round stagnant.
        if added == 0 and url_added == 0:
            await asyncio.sleep(0.8)
            late_snapshot = await _visible_job_card_snapshot(page)
            late_added = add_many(list(late_snapshot.get("ids", [])))
            if late_added:
                stagnant_rounds = 0
                log.info(
                    f"JOB DISCOVERY late-render-{scroll_index}: "
                    f"added={late_added} unique_total={len(all_ids)}"
                )

        if stagnant_rounds >= cfg.stagnant_limit:
            log.warning(
                f"Job discovery stagnant for {stagnant_rounds} rounds; "
                f"stopping at {len(all_ids)} IDs. "
                f"reported_results={reported_count or 'unknown'}."
            )
            await capture_debug(
                page,
                "job_discovery_stagnant",
                cfg,
            )
            break

    # If no DOM/URL IDs were found at all, preserve the old URL fallback.
    if not all_ids:
        all_ids = await extract_job_ids_from_search_url(page.url)

    log.info(
        f"Collected {len(all_ids)} candidate job IDs "
        f"(target={target}, reported_results={reported_count or 'unknown'}, cap={hard_cap})."
    )

    return all_ids[:hard_cap]


# ---------------------------------------------------------------------------
# Job-detail extraction
# ---------------------------------------------------------------------------

async def _first_visible_text(page: Page, selectors: list[str]) -> Optional[str]:
    for selector in selectors:
        try:
            locator = page.locator(selector)
            for i in range(min(await locator.count(), 8)):
                el = locator.nth(i)
                if not await el.is_visible():
                    continue
                text = re.sub(r"\s+", " ", (await el.inner_text()).strip())
                if text:
                    return text
        except Exception:
            continue
    return None


async def _extract_description(page: Page) -> str:
    selectors = [
        ".jobs-description__content",
        ".jobs-box__html-content",
        ".jobs-description-content__text",
        "div[class*='jobs-description-content']",
        "div[class*='jobs-description']",
    ]
    best = ""
    for selector in selectors:
        try:
            locator = page.locator(selector)
            for i in range(min(await locator.count(), 8)):
                el = locator.nth(i)
                if not await el.is_visible():
                    continue
                text = (await el.inner_text()).strip()
                if len(text) > len(best):
                    best = text
        except Exception:
            continue
    return best


def _extract_sections(description: str) -> dict[str, str]:
    lines = _clean_lines(description)
    sections: dict[str, list[str]] = {}
    current: Optional[str] = None
    known = {_normalize_header(x): x for x in KNOWN_SECTION_HEADERS}

    for line in lines:
        normalized = _normalize_header(line)
        if normalized in known:
            current = known[normalized]
            sections.setdefault(current, [])
            continue
        if len(line) <= 100 and line.endswith(":"):
            header = _normalize_header(line)
            key = next((k for k in known if k in header), None)
            if key:
                current = known[key]
                sections.setdefault(current, [])
                continue
        if current:
            sections[current].append(line)

    return {
        key: "\n".join(value).strip()
        for key, value in sections.items()
        if value
    }


def _first_section(sections: dict[str, str], names: list[str]) -> Optional[str]:
    for name in names:
        if sections.get(name):
            return sections[name]
    return None


def _extract_minimum_experience(description: str) -> Optional[str]:
    text = re.sub(r"\s+", " ", description)
    for pattern in EXPERIENCE_PATTERNS:
        match = re.search(pattern, text, re.I)
        if match:
            return match.group(1).strip() + " years"
    return None


def _extract_work_arrangement(scoped_text: str) -> tuple[Optional[str], Optional[str]]:
    employment = next(
        (value for value in _EMPLOYMENT_TYPES if re.search(rf"\b{re.escape(value)}\b", scoped_text, re.I)),
        None,
    )
    arrangement = next(
        (value for value in _ARRANGEMENTS if re.search(rf"\b{re.escape(value)}\b", scoped_text, re.I)),
        None,
    )
    return employment, arrangement


async def extract_selected_job_data(page: Page, cfg: Config) -> dict:
    await jitter_sleep(cfg, factor=0.4)

    title = await _first_visible_text(
        page,
        [
            "h1",
            ".job-details-jobs-unified-top-card__job-title",
            "[data-test-job-title]",
            "[class*='job-title']",
        ],
    )

    company = await _first_visible_text(
        page,
        [
            ".job-details-jobs-unified-top-card__company-name",
            ".job-details-jobs-unified-top-card__primary-description-container a",
            "a[href*='/company/']",
        ],
    )

    top_metadata = await _first_visible_text(
        page,
        [
            ".job-details-jobs-unified-top-card__primary-description-without-tagline",
            ".job-details-jobs-unified-top-card__primary-description",
            ".job-details-jobs-unified-top-card__primary-description-container",
        ],
    ) or ""

    body = ""
    with contextlib.suppress(Exception):
        body = await page.locator("body").inner_text()

    location = await _extract_location_from_jsonld(page)
    location_confidence = "high" if location else "none"

    # A top-card selector may return just the company. Inspect location-specific
    # and alternate metadata selectors before deciding the actual location is unknown.
    if not location:
        location, location_confidence = await _extract_location_from_page_metadata(
            page,
            title or "",
            company or "",
            top_metadata,
        )

    posted = None
    posted_match = re.search(
        r"(?:Posted\s+)?(\d+\s+(?:minute|hour|day|week|month|year)s?\s+ago)",
        body,
        re.I,
    )
    if posted_match:
        posted = posted_match.group(1).strip()
    else:
        reposted = re.search(r"(Reposted\s+\d+\s+(?:day|week|month|year)s?\s+ago)", body, re.I)
        if reposted:
            posted = reposted.group(1).strip()

    applicants = None
    applicant_match = re.search(r"(\d+)\s+(?:people\s+)?clicked\s+apply", body, re.I)
    if applicant_match:
        applicants = int(applicant_match.group(1))

    description = await _extract_description(page)
    sections = _extract_sections(description)

    responsibilities = _first_section(
        sections,
        ["responsibilities", "what you'll do", "what you’ll do", "key responsibilities", "job responsibilities"],
    )
    eligibility = _first_section(
        sections,
        ["eligibility", "eligibility criteria", "requirements", "qualifications", "basic qualifications", "minimum qualifications"],
    )
    preferred_qualifications = _first_section(sections, ["preferred qualifications", "preferred skills"])
    skills = _first_section(sections, ["skills"])
    minimum_experience = _extract_minimum_experience(description)
    employment_type, work_arrangement = _extract_work_arrangement(top_metadata or body[:600])

    return {
        "job_id": None,
        "title": title,
        "company": company,
        "location": location,
        "location_confidence": location_confidence,
        "posted": posted,
        "applicants_clicked_apply": applicants,
        "employment_type": employment_type,
        "work_arrangement": work_arrangement,
        "minimum_experience": minimum_experience,
        "eligibility_criteria": eligibility,
        "responsibilities": responsibilities,
        "preferred_qualifications": preferred_qualifications,
        "skills": skills,
        "description": description or None,
        "url": page.url.split("?", 1)[0].rstrip("/"),
        "source": "LinkedIn",
    }


# ---------------------------------------------------------------------------
# Location picker
# ---------------------------------------------------------------------------

async def _find_visible_location_control(page: Page):
    """Find the location FILTER on the ALL-JOBS page.

    LinkedIn often renders it as a pill whose visible text is the currently
    selected location (e.g. 'India'), not a button containing the word
    'Location'.
    """
    # First: explicit location-ish buttons/inputs.
    for selector in (
        "button[aria-label*='location' i]",
        "button[title*='location' i]",
        "input[placeholder*='location' i]",
        "[data-testid*='location' i]",
    ):
        try:
            locator = page.locator(selector)
            candidates = []
            for i in range(min(await locator.count(), 100)):
                el = locator.nth(i)
                if not await el.is_visible():
                    continue
                box = await el.bounding_box()
                if box and box["y"] < 330:
                    candidates.append((box["y"], box["x"], el))
            if candidates:
                candidates.sort(key=lambda x: (x[0], x[1]))
                return candidates[0][2]
        except Exception:
            pass

    # Second: clickable exact current-location labels in the filter row. We
    # intentionally accept common location names and let selection decide the
    # actual requested value.
    try:
        elements = page.locator("button, [role='button'], a")
        candidates = []
        for i in range(min(await elements.count(), 700)):
            el = elements.nth(i)
            if not await el.is_visible():
                continue
            text = re.sub(r"\s+", " ", (await el.inner_text()).strip())
            aria = (await el.get_attribute("aria-label") or "").strip()
            title = (await el.get_attribute("title") or "").strip()
            combined = f"{text} {aria} {title}".lower()
            if not combined.strip():
                continue
            if "location" not in combined and not any(h in combined for h in _LOCATION_HINTS):
                continue
            box = await el.bounding_box()
            if box and box["y"] < 330:
                candidates.append((box["y"], box["x"], el, text or aria or title))
        if candidates:
            candidates.sort(key=lambda x: (x[0], x[1]))
            log.debug(f"Location filter candidate: {candidates[0][3]!r}")
            return candidates[0][2]
    except Exception:
        pass

    # Third: exact visible text of a common/current location as a clickable
    # ancestor. This covers a pill such as 'India'.
    try:
        texts = page.get_by_text(re.compile(r"^(?:India|United States|Canada|United Kingdom|Australia|Singapore|Germany|France|Remote)$", re.I))
        for i in range(min(await texts.count(), 100)):
            el = texts.nth(i)
            if not await el.is_visible():
                continue
            box = await el.bounding_box()
            if not box or box["y"] >= 330:
                continue
            for ancestor_selector in (
                "xpath=ancestor::*[@role='button'][1]",
                "xpath=ancestor::button[1]",
            ):
                with contextlib.suppress(Exception):
                    ancestor = el.locator(ancestor_selector)
                    if await ancestor.count() and await ancestor.first.is_visible():
                        return ancestor.first
            return el
    except Exception:
        pass

    return None


async def _find_location_input(page: Page):
    selectors = [
        "input[placeholder='City, state, or country']",
        "input[placeholder*='City' i]",
        "input[placeholder*='country' i]",
        "input[placeholder*='state' i]",
        "input[aria-label*='location' i]",
        "input[name*='location' i]",
        "input[id*='location' i]",
    ]
    for selector in selectors:
        try:
            locator = page.locator(selector)
            for i in range(min(await locator.count(), 20)):
                el = locator.nth(i)
                if await el.is_visible():
                    return el
        except Exception:
            continue

    try:
        boxes = page.get_by_role("textbox")
        for i in range(min(await boxes.count(), 20)):
            el = boxes.nth(i)
            if not await el.is_visible():
                continue
            text = " ".join(
                [
                    await el.get_attribute("placeholder") or "",
                    await el.get_attribute("aria-label") or "",
                    await el.get_attribute("name") or "",
                ]
            ).lower()
            if any(k in text for k in ("location", "city", "state", "country")):
                return el
    except Exception:
        pass

    return None


async def select_linkedin_location(page: Page, location: str, cfg: Config) -> bool:
    """Open the ALL-JOBS location filter, search, select a close match, wait for update."""
    location = location.strip()
    if not location:
        return True

    if await _location_already_applied(page, location):
        log.info(f"Location '{location}' is already active; skipping location picker.")
        return True

    log.info(f"Location '{location}' is not active; attempting location filter.")

    for attempt in range(1, 4):
        # IMPORTANT: click the current location pill/filter first.
        control = await _find_visible_location_control(page)
        if control is None:
            log.warning(f"Location filter control not found (attempt {attempt}/3).")
            await capture_location_diagnostics(page, location, cfg)
            await jitter_sleep(cfg, factor=0.3)
            continue

        try:
            box = await control.bounding_box()
            log.info(
                f"Clicking current LinkedIn location filter"
                f"{f' at x={box["x"]:.0f}, y={box["y"]:.0f}' if box else ''}."
            )
        except Exception:
            log.info("Clicking current LinkedIn location filter.")

        try:
            await control.scroll_into_view_if_needed()
        except Exception:
            pass

        clicked = False
        try:
            await control.click(timeout=8000)
            clicked = True
        except Exception as exc:
            log.debug(f"Location-control normal click failed: {exc}")
            with contextlib.suppress(Exception):
                await control.evaluate("el => el.click()")
                clicked = True

        if not clicked:
            await capture_location_diagnostics(page, location, cfg)
            continue

        await jitter_sleep(cfg, factor=0.5)

        # Now, and only now, find the search input inside the opened picker.
        search_input = await _find_location_input(page)
        if search_input is None:
            log.warning("Location filter opened, but its search input was not found.")
            await capture_location_diagnostics(page, location, cfg)
            with contextlib.suppress(Exception):
                await page.keyboard.press("Escape")
            continue

        # Search using initials/leading text first, then full location if needed.
        query = location[: max(3, min(8, len(location)))].strip()
        if not query:
            query = location

        try:
            await search_input.click(timeout=5000)
        except Exception:
            pass

        try:
            await search_input.fill("")
            await search_input.fill(query)
        except Exception as exc:
            log.warning(f"Could not type location search '{query}': {exc}")
            await capture_location_diagnostics(page, location, cfg)
            continue

        await jitter_sleep(cfg, factor=0.6)

        async def find_best_option():
            # Perfect match first.
            try:
                exact = page.get_by_text(
                    re.compile(rf"^\s*{re.escape(location)}\s*$", re.I)
                )
                exact_candidates = []
                for i in range(min(await exact.count(), 50)):
                    el = exact.nth(i)
                    if await el.is_visible():
                        box = await el.bounding_box()
                        if box:
                            exact_candidates.append((box["y"], box["x"], el))
                if exact_candidates:
                    exact_candidates.sort(key=lambda x: (x[0], x[1]))
                    return exact_candidates[0][2]
            except Exception:
                pass

            # ARIA option exact/close match.
            try:
                options = page.get_by_role("option")
                best = None
                best_score = -1
                for i in range(min(await options.count(), 100)):
                    el = options.nth(i)
                    if not await el.is_visible():
                        continue
                    text = re.sub(r"\s+", " ", (await el.inner_text()).strip())
                    low = text.lower()
                    target_low = location.lower()
                    score = 0
                    if low == target_low:
                        score = 100
                    elif target_low in low:
                        score = 80
                    elif query.lower() in low:
                        score = 60
                    if score:
                        box = await el.bounding_box()
                        if box and score > best_score:
                            best = el
                            best_score = score
                if best is not None:
                    return best
            except Exception:
                pass

            # Generic visible text close match.
            try:
                candidates = page.get_by_text(re.compile(rf"{re.escape(query)}", re.I))
                best = None
                best_score = -1
                target_low = location.lower()
                for i in range(min(await candidates.count(), 100)):
                    el = candidates.nth(i)
                    if not await el.is_visible():
                        continue
                    text = re.sub(r"\s+", " ", (await el.inner_text()).strip())
                    low = text.lower()
                    if len(text) > 200:
                        continue
                    score = 20
                    if low == target_low:
                        score = 100
                    elif target_low in low:
                        score = 80
                    elif query.lower() in low:
                        score = 50
                    box = await el.bounding_box()
                    if box and score > best_score:
                        best = el
                        best_score = score
                return best
            except Exception:
                return None

        option = None
        for _ in range(8):
            option = await find_best_option()
            if option:
                break
            await asyncio.sleep(0.35)

        if option is None:
            log.warning(f"No close/perfect location suggestion appeared for '{location}'.")
            await capture_location_diagnostics(page, location, cfg)
            with contextlib.suppress(Exception):
                await page.keyboard.press("Escape")
            continue

        try:
            option_text = re.sub(r"\s+", " ", (await option.inner_text()).strip())
        except Exception:
            option_text = location

        log.info(f"Selecting location suggestion: {option_text!r}")

        try:
            await option.scroll_into_view_if_needed()
        except Exception:
            pass

        before_url = page.url
        try:
            await option.click(timeout=8000)
        except Exception as exc:
            log.debug(f"Location option click failed: {exc}")
            try:
                await option.evaluate("el => el.click()")
            except Exception as js_exc:
                log.warning(f"Location option JS click failed: {js_exc}")
                await capture_location_diagnostics(page, location, cfg)
                continue

        # Give LinkedIn time to close the picker and reload/update the result list.
        for _ in range(30):
            await asyncio.sleep(0.5)
            if await _location_already_applied(page, location):
                log.info(f"Location '{location}' is now active on the results page.")
                return True
            if page.url != before_url:
                with contextlib.suppress(Exception):
                    await page.wait_for_load_state("domcontentloaded", timeout=5000)

        await capture_location_diagnostics(page, location, cfg)

    return False


# ---------------------------------------------------------------------------
# Scraper
# ---------------------------------------------------------------------------

@dataclass
class ScrapeRequest:
    company: str
    quantity: int
    company_jobs_url: Optional[str] = None
    locations: Optional[list[str]] = None
    location: str = ""
    title: str = ""


class LinkedInScraper:
    def __init__(self, cfg: Optional[Config] = None):
        self.cfg = cfg or Config.from_env()
        self.cfg.validate()
        warn_if_state_file_insecure(self.cfg)
        self._playwright: Optional[Playwright] = None
        self._browser: Optional[Browser] = None
        self._context: Optional[BrowserContext] = None

    async def __aenter__(self) -> "LinkedInScraper":
        self._playwright = await async_playwright().start()
        self._browser = await self._playwright.chromium.launch(headless=self.cfg.headless)
        self._context = await self._browser.new_context(
            storage_state=str(self.cfg.state_file),
            viewport={"width": self.cfg.viewport_width, "height": self.cfg.viewport_height},
            locale=self.cfg.locale,
            timezone_id=self.cfg.timezone_id,
        )
        self._context.set_default_navigation_timeout(self.cfg.nav_timeout_ms)
        self._context.set_default_timeout(self.cfg.nav_timeout_ms)
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        with contextlib.suppress(Exception):
            if self._context:
                await self._context.close()
        with contextlib.suppress(Exception):
            if self._browser:
                await self._browser.close()
        with contextlib.suppress(Exception):
            if self._playwright:
                await self._playwright.stop()

    async def scrape_jobs(self, request: ScrapeRequest) -> list[dict]:
        if request.quantity <= 0:
            return []
        new_run_id()
        log.info(f"Starting scrape: company={request.company!r} quantity={request.quantity}")
        return await asyncio.wait_for(
            self._scrape_jobs_inner(request),
            timeout=self.cfg.overall_timeout_s,
        )

    async def _scrape_jobs_inner(self, request: ScrapeRequest) -> list[dict]:
        cfg = self.cfg
        assert self._context is not None

        if not request.company_jobs_url:
            raise ValueError("company_jobs_url is required; pass the actual LinkedIn company jobs URL.")

        if request.locations is not None:
            location_targets = [x.strip() for x in request.locations if x and x.strip()] or [""]
            explicit_multi_location = True
        else:
            location_targets = [request.location.strip()] if request.location.strip() else [""]
            explicit_multi_location = False

        all_jobs: list[dict] = []
        seen_ids: set[str] = set()
        errors: list[str] = []

        page = await self._context.new_page()
        try:
            for loc_index, target_location in enumerate(location_targets, start=1):
                if len(all_jobs) >= request.quantity:
                    break

                prefix = f"loc{loc_index}_{_safe_name(target_location or 'default')}"

                try:
                    await _prepare_results_page(
                        page,
                        cfg,
                        request.company_jobs_url,
                        target_location,
                        prefix,
                    )

                    remaining = request.quantity - len(all_jobs)
                    candidate_ids = await collect_job_ids_from_results(page, cfg, remaining)
                    candidate_ids = [x for x in candidate_ids if x not in seen_ids]

                    if not candidate_ids:
                        await capture_debug(page, f"{prefix}_no_jobs", cfg)
                        raise RuntimeError(f"No job IDs found for location '{target_location}'.")

                    accepted = await self._fetch_and_filter(
                        candidate_ids,
                        request,
                        target_location,
                        explicit_multi_location,
                        seen_ids,
                        remaining,
                    )

                    all_jobs.extend(accepted)
                    log.info(
                        f"Location '{target_location or '[default]'}' contributed {len(accepted)} jobs; "
                        f"total {len(all_jobs)}/{request.quantity}."
                    )

                except Exception as exc:
                    errors.append(f"location '{target_location or 'default'}': {exc}")
                    log.error(f"Location scrape failed for '{target_location or 'default'}': {exc}")
                    await capture_debug(page, f"{prefix}_error", cfg)
                    with contextlib.suppress(Exception):
                        await page.goto("about:blank", wait_until="domcontentloaded", timeout=5000)
        finally:
            await page.close()

        if errors:
            log.warning(f"Completed with {len(errors)} location-level error(s): {errors}")

        log.info(f"FINAL UNIQUE JOB COUNT: {len(all_jobs)}")
        return all_jobs

    async def _fetch_and_filter(
        self,
        job_ids: list[str],
        request: ScrapeRequest,
        target_location: str,
        explicit_multi_location: bool,
        seen_ids: set[str],
        remaining: int,
    ) -> list[dict]:
        cfg = self.cfg
        assert self._context is not None
        accepted: list[dict] = []

        async def fetch_one(job_id: str) -> Optional[dict]:
            await jitter_sleep(cfg)
            job_page = await self._context.new_page()
            try:
                job_url = f"https://www.linkedin.com/jobs/view/{job_id}/"
                await _navigate(job_page, job_url, cfg)
                await jitter_sleep(cfg, factor=0.5)
                await detect_problem_page(job_page)
                data = await extract_selected_job_data(job_page, cfg)
                data["job_id"] = job_id
                data["searched_location"] = target_location or None
                return data
            except Exception as exc:
                log.warning(f"Failed to extract job {job_id}: {exc}")
                await capture_debug(job_page, f"job_{job_id}_error", cfg)
                return None
            finally:
                await job_page.close()

        concurrency = max(cfg.max_concurrency, 1)
        for i in range(0, len(job_ids), concurrency):
            if len(accepted) >= remaining:
                break

            batch = job_ids[i:i + concurrency]
            log.info(
                f"FETCH WAVE {i // concurrency + 1}: "
                f"fetching {len(batch)} job(s) with concurrency={concurrency}"
            )
            results = await asyncio.gather(*(fetch_one(job_id) for job_id in batch))

            for job_id, data in zip(batch, results):
                if data is None or job_id in seen_ids:
                    continue

                actual_company = (data.get("company") or "").strip()
                actual_title = (data.get("title") or "").strip()

                if not actual_company:
                    if cfg.strict_company_match:
                        log.warning(f"Job {job_id}: company unavailable; skipped in strict mode.")
                        continue
                    data["company_verified"] = False
                elif not _company_matches(request.company, actual_company):
                    log.debug(
                        f"Job {job_id}: company mismatch; expected={request.company!r} actual={actual_company!r}"
                    )
                    continue
                else:
                    data["company_verified"] = True

                if request.title and request.title.lower() not in actual_title.lower():
                    continue

                if request.location and not explicit_multi_location:
                    actual_location = (data.get("location") or "").lower()
                    if request.location.lower() not in actual_location:
                        continue

                seen_ids.add(job_id)
                accepted.append(data)

                log.info(
                    f"JOB ACCEPTED: {len(accepted)}/{remaining} | "
                    f"id={job_id} | title={actual_title!r}"
                )

                if len(accepted) >= remaining:
                    break

        return accepted
