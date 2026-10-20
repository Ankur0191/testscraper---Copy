from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import (
    Page,
    TimeoutError as PlaywrightTimeoutError,
    sync_playwright,
)


STATE_FILE = "linkedin_state.json"
DEBUG_DIR = Path("debug")


def debug(message: str):
    print(f"[DEBUG] {message}")


def save_debug(page: Page, name: str):
    DEBUG_DIR.mkdir(exist_ok=True)

    try:
        page.screenshot(
            path=str(DEBUG_DIR / f"{name}.png"),
            full_page=True,
        )
        debug(f"Screenshot saved: debug/{name}.png")
    except Exception as e:
        debug(f"Screenshot failed: {e}")

    try:
        (DEBUG_DIR / f"{name}.html").write_text(
            page.content(),
            encoding="utf-8",
        )
        debug(f"HTML saved: debug/{name}.html")
    except Exception as e:
        debug(f"HTML save failed: {e}")


def detect_problem_page(page: Page):

    url = page.url.lower()

    if "/login" in url:
        raise RuntimeError(
            "LinkedIn redirected to login. "
            "Run save_session.py again."
        )

    if "checkpoint" in url:
        raise RuntimeError(
            "LinkedIn opened a verification/checkpoint page."
        )

    try:
        body = page.locator("body").inner_text().lower()

        for phrase in [
            "verify your identity",
            "security verification",
            "unusual activity",
            "captcha",
        ]:
            if phrase in body:
                raise RuntimeError(
                    f"LinkedIn appears to be showing "
                    f"a verification page: {phrase}"
                )

    except RuntimeError:
        raise
    except Exception:
        pass


def find_show_all_jobs_link(page: Page):

    debug("Looking for 'Show all jobs'...")

    # 1. Role based
    try:
        locator = page.get_by_role(
            "link",
            name=re.compile(
                r"show\s+all\s+jobs",
                re.I,
            ),
        )

        count = locator.count()

        debug(
            f"Role locator count: {count}"
        )

        if count:
            return locator.first

    except Exception as e:
        debug(
            f"Role locator error: {e}"
        )

    # 2. Text based
    try:
        locator = page.get_by_text(
            re.compile(
                r"show\s+all\s+jobs",
                re.I,
            )
        )

        count = locator.count()

        debug(
            f"Text locator count: {count}"
        )

        if count:
            return locator.first

    except Exception as e:
        debug(
            f"Text locator error: {e}"
        )

    return None


def extract_job_ids_from_search_url(url: str):

    debug(
        "Extracting job IDs from search URL..."
    )

    parsed = urlparse(url)
    params = parse_qs(parsed.query)

    job_ids = []

    # currentJobId
    current_job_id = params.get(
        "currentJobId",
        [None],
    )[0]

    if current_job_id:
        job_ids.append(current_job_id)

    # originToLandingJobPostings
    origin_jobs = params.get(
        "originToLandingJobPostings",
        [],
    )

    if origin_jobs:

        for value in origin_jobs:

            for job_id in value.split(","):

                job_id = job_id.strip()

                if (
                    job_id
                    and job_id not in job_ids
                ):
                    job_ids.append(job_id)

    debug(
        f"Extracted {len(job_ids)} job IDs:"
    )

    for job_id in job_ids:
        debug(
            f"  {job_id}"
        )

    return job_ids


def extract_selected_job_data(page: Page):

    """
    Extract information from the currently selected
    job detail panel.
    """

    result = {
        "title": None,
        "company": None,
        "location": None,
        "posted": None,
        "url": page.url.split("?")[0],
    }

    # ---------------------------------------------------------
    # Title
    # ---------------------------------------------------------

    title_selectors = [
        "h1",
        ".job-details-jobs-unified-top-card__job-title",
        "[data-test-job-title]",
    ]

    for selector in title_selectors:

        try:

            loc = page.locator(selector)

            if loc.count():

                text = (
                    loc.first.inner_text()
                    .strip()
                    .replace("\n", " ")
                )

                if text:
                    result["title"] = text
                    break

        except Exception:
            pass

    # ---------------------------------------------------------
    # Company
    # ---------------------------------------------------------

    company_selectors = [
        ".job-details-jobs-unified-top-card__company-name",
        ".job-details-jobs-unified-top-card__primary-description-container a",
    ]

    for selector in company_selectors:

        try:

            loc = page.locator(selector)

            if loc.count():

                text = (
                    loc.first.inner_text()
                    .strip()
                    .replace("\n", " ")
                )

                if text:
                    result["company"] = text
                    break

        except Exception:
            pass

    # ---------------------------------------------------------
    # Location
    # ---------------------------------------------------------

    try:

        body_text = page.locator(
            "body"
        ).inner_text()

        lines = [
            line.strip()
            for line in body_text.splitlines()
            if line.strip()
        ]

        # Find a likely location near the title/company.
        for line in lines:

            lower = line.lower()

            if (
                "india" in lower
                or "mumbai" in lower
                or "delhi" in lower
                or "bangalore" in lower
                or "bengaluru" in lower
                or "remote" in lower
                or "hybrid" in lower
            ):

                if (
                    len(line) < 200
                    and "posted" not in lower
                ):
                    result["location"] = line
                    break

    except Exception:
        pass

    # ---------------------------------------------------------
    # Posted date
    # ---------------------------------------------------------

    try:

        body = page.locator(
            "body"
        ).inner_text()

        match = re.search(
            r"(Posted\s+[^,\n]+)",
            body,
            flags=re.I,
        )

        if match:
            result["posted"] = (
                match.group(1).strip()
            )

    except Exception:
        pass

    return result


def scrape_jobs(
    company: str,
    location: str,
    title: str,
    quantity: int,
    headed: bool = True,
):

    company_slug = (
        company
        .strip()
        .lower()
        .replace(" ", "-")
    )

    company_jobs_url = (
        f"https://www.linkedin.com/company/"
        f"{company_slug}/jobs/"
    )

    debug("=" * 70)
    debug("STARTING LINKEDIN SCRAPER")
    debug("=" * 70)

    debug(
        f"Company: {company}"
    )

    debug(
        f"Location: {location}"
    )

    debug(
        f"Title: {title}"
    )

    debug(
        f"Quantity: {quantity}"
    )

    debug(
        f"Company jobs URL: {company_jobs_url}"
    )

    with sync_playwright() as p:

        browser = p.chromium.launch(
            headless=not headed
        )

        context = browser.new_context(
            storage_state=STATE_FILE,
            viewport={
                "width": 1440,
                "height": 1000,
            },
            locale="en-US",
        )

        page = context.new_page()

        # -----------------------------------------------------
        # Open company jobs page
        # -----------------------------------------------------

        debug(
            "Opening company jobs page..."
        )

        response = page.goto(
            company_jobs_url,
            wait_until="domcontentloaded",
            timeout=60000,
        )

        if response:
            debug(
                f"HTTP status: {response.status}"
            )

        page.wait_for_timeout(5000)

        debug(
            f"Current URL: {page.url}"
        )

        debug(
            f"Page title: {page.title()}"
        )

        detect_problem_page(page)

        save_debug(
            page,
            "01_company_page",
        )

        # -----------------------------------------------------
        # Scroll
        # -----------------------------------------------------

        debug(
            "Scrolling company page..."
        )

        for i in range(10):

            debug(
                f"Scroll {i + 1}/10"
            )

            page.mouse.wheel(
                0,
                1300,
            )

            page.wait_for_timeout(1200)

        save_debug(
            page,
            "02_company_page_scrolled",
        )

        # -----------------------------------------------------
        # Find Show All Jobs
        # -----------------------------------------------------

        show_all = find_show_all_jobs_link(
            page
        )

        if not show_all:

            save_debug(
                page,
                "ERROR_NO_SHOW_ALL_JOBS",
            )

            raise RuntimeError(
                "Could not find 'Show all jobs'."
            )

        debug(
            "'Show all jobs' found."
        )

        try:
            debug(
                f"Href: "
                f"{show_all.get_attribute('href')}"
            )
        except Exception:
            pass

        # -----------------------------------------------------
        # Click
        # -----------------------------------------------------

        debug(
            "Clicking 'Show all jobs'..."
        )

        try:

            show_all.scroll_into_view_if_needed()

            page.wait_for_timeout(1000)

            show_all.click(
                timeout=10000
            )

        except Exception as e:

            debug(
                f"Click failed: {e}"
            )

            debug(
                "Trying JavaScript click..."
            )

            page.evaluate(
                "(el) => el.click()",
                show_all,
            )

        # -----------------------------------------------------
        # Wait for jobs page
        # -----------------------------------------------------

        debug(
            "Waiting for jobs search page..."
        )

        try:

            page.wait_for_url(
                re.compile(
                    r"linkedin\.com/jobs/"
                ),
                timeout=20000,
            )

        except PlaywrightTimeoutError:

            debug(
                "URL wait timed out."
            )

        page.wait_for_timeout(4000)

        debug(
            f"Jobs URL: {page.url}"
        )

        save_debug(
            page,
            "03_jobs_page",
        )

        detect_problem_page(page)

        # -----------------------------------------------------
        # Read result count
        # -----------------------------------------------------

        try:

            body = page.locator(
                "body"
            ).inner_text()

            match = re.search(
                r"(\d+)\s+results",
                body,
                re.I,
            )

            if match:

                debug(
                    f"LinkedIn reports "
                    f"{match.group(1)} results."
                )

        except Exception:
            pass

        # -----------------------------------------------------
        # Get job IDs from URL
        # -----------------------------------------------------

        job_ids = extract_job_ids_from_search_url(
            page.url
        )

        if not job_ids:

            browser.close()

            raise RuntimeError(
                "Could not find job IDs in LinkedIn "
                "search-results URL."
            )

        debug(
            f"Found {len(job_ids)} job IDs."
        )

        # -----------------------------------------------------
        # Visit each job
        # -----------------------------------------------------

        jobs = []

        for index, job_id in enumerate(
            job_ids,
            start=1,
        ):

            if len(jobs) >= quantity:
                break

            job_url = (
                f"https://www.linkedin.com/jobs/view/"
                f"{job_id}/"
            )

            debug(
                "-" * 70
            )

            debug(
                f"Opening job {index}/{len(job_ids)}"
            )

            debug(
                f"Job ID: {job_id}"
            )

            debug(
                f"URL: {job_url}"
            )

            try:

                page.goto(
                    job_url,
                    wait_until="domcontentloaded",
                    timeout=60000,
                )

                page.wait_for_timeout(
                    2000
                )

                detect_problem_page(page)

                data = extract_selected_job_data(
                    page
                )

                data["job_id"] = job_id

                debug(
                    f"TITLE: {data['title']}"
                )

                debug(
                    f"COMPANY: {data['company']}"
                )

                debug(
                    f"LOCATION: {data['location']}"
                )

                # -------------------------------------------------
                # Company filter
                # -------------------------------------------------

                if (
                    data["company"]
                    and company.lower()
                    not in data["company"].lower()
                ):

                    debug(
                        "Skipping because company does not match."
                    )

                    continue

                # -------------------------------------------------
                # Title filter
                #
                # This is intentionally flexible:
                # "Engineer" matches "Applied AI Engineer"
                # -------------------------------------------------

                if title:

                    title_lower = title.lower()

                    actual_title = (
                        data["title"]
                        or ""
                    ).lower()

                    if (
                        title_lower
                        not in actual_title
                    ):

                        debug(
                            f"Skipping: title "
                            f"'{data['title']}' "
                            f"doesn't contain "
                            f"'{title}'."
                        )

                        continue

                # -------------------------------------------------
                # Location filter
                # -------------------------------------------------

                if location:

                    requested_location = (
                        location.lower()
                    )

                    actual_location = (
                        data["location"]
                        or ""
                    ).lower()

                    if (
                        requested_location
                        not in actual_location
                    ):

                        debug(
                            f"Skipping: location "
                            f"'{data['location']}' "
                            f"doesn't contain "
                            f"'{location}'."
                        )

                        continue

                jobs.append(data)

                debug(
                    f"ACCEPTED JOB "
                    f"({len(jobs)}/{quantity})"
                )

            except Exception as e:

                debug(
                    f"Failed to extract "
                    f"job {job_id}: {e}"
                )

        browser.close()

        debug("=" * 70)

        debug(
            f"FINAL JOB COUNT: {len(jobs)}"
        )

        debug("=" * 70)

        return jobs