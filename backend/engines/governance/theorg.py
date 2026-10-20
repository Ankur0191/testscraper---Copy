from __future__ import annotations

import base64
import re
from dataclasses import dataclass
from typing import Any
from urllib.parse import (
    parse_qs,
    quote,
    unquote,
    urljoin,
    urlparse,
)

from bs4 import BeautifulSoup, Tag
from playwright.sync_api import (
    TimeoutError as PlaywrightTimeoutError,
    sync_playwright,
)


# ============================================================
# CONFIG
# ============================================================

BING_URL = "https://www.bing.com/search"

THEORG_HOSTS = {
    "theorg.com",
    "www.theorg.com",
}

MAX_SEARCH_RESULTS_PER_QUERY = 12
MAX_PAGES_TO_OPEN = 6
MAX_PEOPLE_PER_PAGE = 100

SEARCH_TIMEOUT = 60_000
PAGE_TIMEOUT = 60_000

VIEWPORT = {
    "width": 1440,
    "height": 1000,
}


# ============================================================
# DIRECT THE ORG SOURCES
# ============================================================
#
# Direct public URLs take priority over search discovery.
#
# Add companies here when we already know the correct public
# The Org organization/team page.
#
# Search is still used as fallback for companies not listed here.
# ============================================================

DIRECT_THEORG_URLS: dict[str, list[str]] = {
    "qima": [
        "https://theorg.com/org/qima/teams/leadership-team-1",
    ],
}


# ============================================================
# ORDINARY UI CLEANUP
# ============================================================

CLEANUP_SELECTORS = [
    # The Org promotional banner identified during testing.
    ".sc-cba6a8da-2.iIZwEj",

    # Common ordinary UI overlays.
    "[role='dialog']",
    "[aria-modal='true']",
    ".cookie-banner",
    ".cookie-consent",
    ".cookies",
    ".gdpr",
    ".modal-backdrop",
    ".newsletter-popup",
    ".popup",
]

PROMOTIONAL_TEXT_PATTERNS = [
    re.compile(r"50%\s*off", re.I),
    re.compile(r"sign\s*up\s*now", re.I),
]


# ============================================================
# DATA MODEL
# ============================================================

@dataclass
class SearchResult:
    title: str
    url: str
    snippet: str | None = None
    score: float = 0.0


# ============================================================
# LOGGING
# ============================================================

def log(message: str) -> None:
    print(f"[THEORG] {message}")


def warn(message: str) -> None:
    print(f"[THEORG][WARN] {message}")


def error(message: str) -> None:
    print(f"[THEORG][ERROR] {message}")


# ============================================================
# TEXT HELPERS
# ============================================================

def clean(value: str | None) -> str | None:
    if not value:
        return None

    value = re.sub(
        r"\s+",
        " ",
        value,
    ).strip()

    return value or None


def normalize_company_name(
    value: str,
) -> str:
    value = value.lower().strip()

    value = re.sub(
        r"[^a-z0-9\s-]",
        " ",
        value,
    )

    value = re.sub(
        r"\s+",
        " ",
        value,
    )

    return value.strip()


def company_tokens(
    company_name: str,
) -> list[str]:
    return [
        token
        for token in normalize_company_name(
            company_name
        ).split()
        if len(token) >= 2
    ]


def company_slug(
    company_name: str,
) -> str:
    value = normalize_company_name(
        company_name
    )

    value = value.replace(
        " ",
        "-",
    )

    value = re.sub(
        r"-+",
        "-",
        value,
    )

    return value.strip("-")


def looks_like_person_name(
    value: str | None,
) -> bool:
    value = clean(value)

    if not value:
        return False

    if len(value) < 3 or len(value) > 100:
        return False

    words = value.split()

    if not 2 <= len(words) <= 7:
        return False

    bad_words = {
        "people",
        "jobs",
        "teams",
        "organization",
        "overview",
        "departments",
        "contact",
        "about",
        "search",
        "leadership",
        "board",
        "directors",
        "executive",
        "team",
        "company",
        "employees",
        "members",
        "careers",
        "locations",
        "offices",
        "explore",
        "profile",
    }

    if any(
        word.lower().strip(".,")
        in bad_words
        for word in words
    ):
        return False

    if any(
        char in value
        for char in (
            "@",
            "{",
            "}",
            "[",
            "]",
        )
    ):
        return False

    alpha_tokens = [
        word
        for word in words
        if re.search(
            r"[A-Za-zÀ-ÿ]",
            word,
        )
    ]

    return len(alpha_tokens) >= 2


def looks_like_role(
    value: str | None,
) -> bool:
    value = clean(value)

    if not value:
        return False

    lower = value.lower()

    role_terms = (
        "ceo",
        "chief",
        "cfo",
        "coo",
        "cto",
        "cio",
        "cmo",
        "president",
        "director",
        "vice president",
        "vice-president",
        "vp",
        "head of",
        "founder",
        "chair",
        "chairman",
        "chairwoman",
        "general manager",
        "managing director",
        "officer",
        "partner",
        "executive",
        "manager",
    )

    return any(
        term in lower
        for term in role_terms
    )


# ============================================================
# URL HELPERS
# ============================================================

def is_theorg_url(
    url: str,
) -> bool:
    try:
        host = (
            urlparse(url)
            .netloc
            .lower()
            .split(":")[0]
        )

        return host in THEORG_HOSTS

    except Exception:
        return False


def normalize_url(
    url: str,
) -> str:
    parsed = urlparse(url)

    return (
        f"{parsed.scheme}://"
        f"{parsed.netloc}"
        f"{parsed.path}"
    ).rstrip("/")


def decode_bing_u_parameter(
    value: str,
) -> str | None:
    if not value:
        return None

    raw = unquote(value)

    if raw.startswith(
        (
            "https://",
            "http://",
        )
    ):
        return raw

    payload = raw

    if payload.startswith("a1"):
        payload = payload[2:]

    payload += "=" * (
        (-len(payload)) % 4
    )

    try:
        decoded = base64.urlsafe_b64decode(
            payload.encode("utf-8")
        ).decode(
            "utf-8",
            errors="ignore",
        )

        decoded = unquote(
            decoded
        )

        if decoded.startswith(
            (
                "https://",
                "http://",
            )
        ):
            return decoded

    except Exception:
        pass

    return None


def unwrap_bing_url(
    href: str,
) -> str | None:
    href = unquote(
        href.strip()
    )

    if not href:
        return None

    if href.startswith(
        (
            "https://",
            "http://",
        )
    ):
        parsed = urlparse(href)

        params = parse_qs(
            parsed.query
        )

        for key in (
            "url",
            "target",
            "redirect",
        ):
            values = params.get(key)

            if values:
                candidate = unquote(
                    values[0]
                )

                if candidate.startswith(
                    (
                        "https://",
                        "http://",
                    )
                ):
                    return candidate

        values = params.get("u")

        if values:
            candidate = (
                decode_bing_u_parameter(
                    values[0]
                )
            )

            if candidate:
                return candidate

        return href

    if href.startswith("/url?"):
        parsed = urlparse(
            href
        )

        params = parse_qs(
            parsed.query
        )

        for key in (
            "q",
            "url",
        ):
            values = params.get(
                key
            )

            if values:
                candidate = unquote(
                    values[0]
                )

                if candidate.startswith(
                    (
                        "https://",
                        "http://",
                    )
                ):
                    return candidate

    return None


# ============================================================
# DIRECT URL HELPERS
# ============================================================

def get_direct_theorg_urls(
    company_name: str,
) -> list[str]:
    key = normalize_company_name(
        company_name
    )

    urls = DIRECT_THEORG_URLS.get(
        key,
        [],
    )

    valid_urls: list[str] = []

    for url in urls:
        if is_theorg_url(url):
            valid_urls.append(
                normalize_url(url)
            )

    return valid_urls


# ============================================================
# BING QUERIES
# ============================================================

def build_bing_queries(
    company_name: str,
) -> list[tuple[str, str]]:
    company = company_name.strip()
    slug = company_slug(
        company
    )

    return [
        (
            "organization_exact",
            (
                f"site:theorg.com/org/{slug} "
                f'"{company}"'
            ),
        ),
        (
            "leadership",
            (
                f'site:theorg.com/org/ '
                f'"{company}" '
                f'leadership'
            ),
        ),
        (
            "executive",
            (
                f'site:theorg.com/org/ '
                f'"{company}" '
                f'executive CEO'
            ),
        ),
        (
            "board",
            (
                f'site:theorg.com/org/ '
                f'"{company}" '
                f'board'
            ),
        ),
    ]


# ============================================================
# SEARCH RESULT SCORING
# ============================================================

def score_search_result(
    result: SearchResult,
    company_name: str,
    query_type: str,
) -> float:
    score = 0.0

    company_norm = normalize_company_name(
        company_name
    )

    slug = company_slug(
        company_name
    )

    title = (
        result.title or ""
    ).lower()

    url = (
        result.url or ""
    ).lower()

    snippet = (
        result.snippet or ""
    ).lower()

    combined = (
        f"{title} "
        f"{url} "
        f"{snippet}"
    )

    if "/org/" in url:
        score += 60

    if f"/org/{slug}" in url:
        score += 100

    if company_norm in combined:
        score += 60

    for token in company_tokens(
        company_name
    ):
        if token in combined:
            score += 8

    if query_type == "organization_exact":
        score += 35

    elif query_type == "leadership":
        if "leadership" in combined:
            score += 30

    elif query_type == "executive":
        if any(
            term in combined
            for term in (
                "executive",
                "ceo",
                "chief",
                "leadership",
            )
        ):
            score += 30

    elif query_type == "board":
        if "board" in combined:
            score += 30

    if "/teams/" in url:
        score += 20

    if any(
        bad in url
        for bad in (
            "/search",
            "/blog",
            "/jobs",
            "/article",
        )
    ):
        score -= 50

    return score


# ============================================================
# BING RESULT EXTRACTION
# ============================================================

def extract_bing_results(
    html: str,
    company_name: str,
    query_type: str,
) -> list[SearchResult]:

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    candidates: list[
        SearchResult
    ] = []

    seen: set[str] = set()

    containers = soup.select(
        "li.b_algo"
    )

    if not containers:
        containers = soup.select(
            "li[class*='b_algo']"
        )

    log(
        f"Bing result containers: "
        f"{len(containers)}"
    )

    for index, container in enumerate(
        containers,
        start=1,
    ):

        if not isinstance(
            container,
            Tag,
        ):
            continue

        anchor = container.select_one(
            "h2 a[href]"
        )

        if not anchor:
            anchor = container.select_one(
                "a[href]"
            )

        if not anchor:
            continue

        href = anchor.get(
            "href"
        )

        if not href:
            continue

        raw_href = str(
            href
        )

        destination = (
            unwrap_bing_url(
                raw_href
            )
        )

        log(
            f"Result #{index} raw href: "
            f"{raw_href[:250]}"
        )

        if not destination:
            warn(
                f"Result #{index}: "
                f"could not decode destination"
            )
            continue

        if not is_theorg_url(
            destination
        ):
            continue

        url = normalize_url(
            destination
        )

        if url in seen:
            continue

        title_node = container.select_one(
            "h2"
        )

        if title_node:
            title = clean(
                title_node.get_text(
                    " ",
                    strip=True,
                )
            )
        else:
            title = clean(
                anchor.get_text(
                    " ",
                    strip=True,
                )
            )

        title = title or url

        snippet = None

        snippet_node = (
            container.select_one(
                ".b_caption"
            )
            or container.select_one(
                ".b_paractl"
            )
        )

        if snippet_node:
            snippet = clean(
                snippet_node.get_text(
                    " ",
                    strip=True,
                )
            )

        result = SearchResult(
            title=title,
            url=url,
            snippet=snippet,
        )

        result.score = (
            score_search_result(
                result,
                company_name,
                query_type,
            )
        )

        candidates.append(
            result
        )

        seen.add(url)

    candidates.sort(
        key=lambda item: item.score,
        reverse=True,
    )

    return candidates[
        :MAX_SEARCH_RESULTS_PER_QUERY
    ]


# ============================================================
# BING SEARCH
# ============================================================

def bing_search(
    query: str,
    company_name: str,
    query_type: str,
    *,
    headed: bool = False,
) -> list[SearchResult]:

    log("=" * 70)
    log("BING SEARCH")
    log(
        f"Query type: {query_type}"
    )
    log(
        f"Query: {query}"
    )
    log("=" * 70)

    search_url = (
        f"{BING_URL}"
        f"?q={quote(query)}"
        f"&count=10"
        f"&setlang=en"
        f"&cc=us"
    )

    with sync_playwright() as p:
        browser = None

        try:

            browser = p.chromium.launch(
                headless=not headed
            )

            context = browser.new_context(
                viewport=VIEWPORT,
                locale="en-US",
            )

            page = context.new_page()

            response = page.goto(
                search_url,
                wait_until="domcontentloaded",
                timeout=SEARCH_TIMEOUT,
            )

            status = (
                response.status
                if response
                else None
            )

            log(
                f"Bing HTTP status: "
                f"{status}"
            )

            log(
                f"Bing final URL: "
                f"{page.url}"
            )

            log(
                f"Bing title: "
                f"{page.title()}"
            )

            page.wait_for_timeout(
                1500
            )

            html = page.content()

            if not html.strip():
                raise RuntimeError(
                    "Bing returned empty HTML."
                )

            results = (
                extract_bing_results(
                    html,
                    company_name,
                    query_type,
                )
            )

            log(
                f"The Org results found: "
                f"{len(results)}"
            )

            for index, result in enumerate(
                results,
                start=1,
            ):
                log(
                    f"{index}. "
                    f"[{result.score:.1f}] "
                    f"{result.title}"
                )
                log(
                    f"   {result.url}"
                )

            return results

        except PlaywrightTimeoutError as exc:
            error(
                f"Bing timeout: {exc}"
            )
            return []

        except Exception as exc:
            error(
                f"Bing failed: {exc}"
            )
            return []

        finally:
            if browser:
                try:
                    browser.close()
                except Exception:
                    pass


# ============================================================
# THE ORG OVERLAY CLEANUP
# ============================================================

def remove_theorg_overlays(
    page,
) -> None:

    removed = 0

    for selector in CLEANUP_SELECTORS:

        try:

            locator = page.locator(
                selector
            )

            count = locator.count()

            if count <= 0:
                continue

            locator.evaluate_all(
                """
                elements => {
                    for (const element of elements) {
                        element.remove();
                    }
                }
                """
            )

            removed += count

            log(
                f"Removed {count} "
                f"UI element(s): "
                f"{selector}"
            )

        except Exception as exc:
            warn(
                f"Cleanup failed for "
                f"{selector}: {exc}"
            )

    # Text fallback for the promotion banner.
    try:

        body = page.locator(
            "body"
        )

        for pattern in (
            PROMOTIONAL_TEXT_PATTERNS
        ):

            matches = body.get_by_text(
                pattern,
                exact=False,
            )

            count = matches.count()

            for index in range(
                min(count, 20)
            ):

                try:

                    matches.nth(
                        index
                    ).evaluate(
                        """
                        element => {
                            let current = element;

                            for (let i = 0; i < 6; i++) {
                                if (!current.parentElement) {
                                    break;
                                }

                                const parent =
                                    current.parentElement;

                                const text =
                                    parent.innerText || "";

                                if (
                                    text.length < 2500 &&
                                    (
                                        text
                                            .toLowerCase()
                                            .includes("sign up") ||
                                        text
                                            .toLowerCase()
                                            .includes("50% off")
                                    )
                                ) {
                                    current = parent;
                                } else {
                                    break;
                                }
                            }

                            current.remove();
                        }
                        """
                    )

                    removed += 1

                except Exception as exc:
                    warn(
                        f"Text cleanup failed: "
                        f"{exc}"
                    )

    except Exception as exc:
        warn(
            f"Promotional fallback failed: "
            f"{exc}"
        )

    log(
        f"Total UI elements removed: "
        f"{removed}"
    )


# ============================================================
# FETCH THE ORG PAGE
# ============================================================

def fetch_theorg_page(
    url: str,
    *,
    headed: bool = False,
) -> tuple[str, str]:

    if not is_theorg_url(
        url
    ):
        raise ValueError(
            f"Not a The Org URL: "
            f"{url}"
        )

    log(
        f"Opening The Org page: "
        f"{url}"
    )

    with sync_playwright() as p:
        browser = None

        try:

            browser = p.chromium.launch(
                headless=not headed
            )

            context = browser.new_context(
                viewport=VIEWPORT,
                locale="en-US",
            )

            page = context.new_page()

            response = page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=PAGE_TIMEOUT,
            )

            status = (
                response.status
                if response
                else None
            )

            log(
                f"The Org HTTP status: "
                f"{status}"
            )

            log(
                f"The Org final URL: "
                f"{page.url}"
            )

            log(
                f"The Org title: "
                f"{page.title()}"
            )

            try:
                page.wait_for_load_state(
                    "networkidle",
                    timeout=10_000,
                )
            except Exception:
                pass

            page.wait_for_timeout(
                2500
            )

            remove_theorg_overlays(
                page
            )

            page.wait_for_timeout(
                500
            )

            html = page.content()

            if not html.strip():
                raise RuntimeError(
                    "The Org returned empty HTML."
                )

            log(
                f"Final DOM size: "
                f"{len(html):,}"
            )

            return (
                html,
                page.url,
            )

        except PlaywrightTimeoutError:
            raise

        finally:

            if browser:
                try:
                    browser.close()
                except Exception:
                    pass


# ============================================================
# HTML CLEANUP
# ============================================================

def cleanup_public_html(
    html: str,
) -> str:

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    removed = 0

    for selector in CLEANUP_SELECTORS:

        nodes = soup.select(
            selector
        )

        for node in nodes:
            node.decompose()
            removed += 1

    log(
        f"BeautifulSoup cleanup removed "
        f"{removed} UI elements"
    )

    return str(soup)


# ============================================================
# THE ORG PEOPLE EXTRACTION
# ============================================================

def extract_people_from_theorg_page(
    html: str,
    source_url: str,
    company_name: str,
) -> list[dict[str, Any]]:

    html = cleanup_public_html(html)

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    people: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    # ========================================================
    # THE ORG TEAM PAGE STRUCTURE
    #
    # QIMA currently renders the leadership list approximately
    # as:
    #
    # <p>Guillaume Camus</p>
    # <p>Techops Manager</p>
    #
    # <p>Jorge Sebastian Scheggia</p>
    # <p>Managing Director Food America</p>
    #
    # Therefore, process the <p> elements IN ORDER instead of
    # treating each one as an independent card.
    # ========================================================

    paragraphs = soup.select("p")

    sequence: list[tuple[int, str, Tag]] = []

    for index, node in enumerate(paragraphs):

        text = clean(
            node.get_text(
                " ",
                strip=True,
            )
        )

        if not text:
            continue

        sequence.append(
            (
                index,
                text,
                node,
            )
        )

    log(
        f"Paragraph elements: {len(sequence)}"
    )

    # --------------------------------------------------------
    # Walk the page in order.
    # --------------------------------------------------------

    i = 0

    while i < len(sequence):

        _, current_text, current_node = (
            sequence[i]
        )

        # A valid person name must:
        # 1. Look like a person name
        # 2. NOT itself look like a job title
        if (
            not looks_like_person_name(
                current_text
            )
            or looks_like_role(
                current_text
            )
        ):
            i += 1
            continue

        name = current_text

        name_key = name.casefold()

        if name_key in seen_names:
            i += 1
            continue

        # ----------------------------------------------------
        # Find the NEXT meaningful paragraph.
        # In the current The Org layout this is the role.
        # ----------------------------------------------------

        role = None
        role_node: Tag | None = None

        j = i + 1

        while j < len(sequence):

            _, next_text, next_node = (
                sequence[j]
            )

            if not next_text:
                j += 1
                continue

            # Stop if another person starts before a role.
            if (
                looks_like_person_name(
                    next_text
                )
                and not looks_like_role(
                    next_text
                )
            ):
                break

            if looks_like_role(
                next_text
            ):
                role = next_text
                role_node = next_node
                break

            j += 1

        # ----------------------------------------------------
        # Extract links around this person.
        # ----------------------------------------------------

        profile_url = None
        linkedin_url = None

        # Search the name node first.
        for anchor in current_node.select(
            "a[href]"
        ):

            href = str(
                anchor.get("href")
            )

            absolute = urljoin(
                source_url,
                href,
            )

            if (
                is_theorg_url(
                    absolute
                )
                and profile_url is None
            ):
                profile_url = normalize_url(
                    absolute
                )

            if (
                "linkedin.com/in/"
                in href
                and linkedin_url is None
            ):
                linkedin_url = href

        # Then check the role node.
        if role_node:

            for anchor in role_node.select(
                "a[href]"
            ):

                href = str(
                    anchor.get("href")
                )

                absolute = urljoin(
                    source_url,
                    href,
                )

                if (
                    is_theorg_url(
                        absolute
                    )
                    and profile_url is None
                ):
                    profile_url = normalize_url(
                        absolute
                    )

                if (
                    "linkedin.com/in/"
                    in href
                    and linkedin_url is None
                ):
                    linkedin_url = href

        # ----------------------------------------------------
        # Evidence
        # ----------------------------------------------------

        if role:
            evidence = (
                f"{name} {role}"
            )
        else:
            evidence = name

        people.append(
            {
                "name": name,
                "role": role,
                "company": company_name,
                "source_type": (
                    "third_party_public"
                ),
                "source_url": source_url,
                "profile_url": profile_url,
                "linkedin_url": linkedin_url,
                "evidence": evidence,
            }
        )

        seen_names.add(
            name_key
        )

        log(
            f"Extracted: "
            f"{name} → "
            f"{role or 'ROLE NOT FOUND'}"
        )

        # ----------------------------------------------------
        # Move past the role if we consumed one.
        # ----------------------------------------------------

        if role:
            i = j + 1
        else:
            i += 1

        if len(people) >= MAX_PEOPLE_PER_PAGE:
            break

    log(
        f"People extracted: "
        f"{len(people)}"
    )

    return people
"""
    html: str,
    source_url: str,
    company_name: str,
) -> list[dict[str, Any]]:

    html = cleanup_public_html(
        html
    )

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    people: list[
        dict[str, Any]
    ] = []

    seen: set[
        tuple[str, str]
    ] = set()

    candidate_nodes = soup.select(
        "article, "
        "[class*='person'], "
        "[class*='member'], "
        "[class*='profile'], "
        "[class*='employee'], "
        "[class*='team'], "
        "[class*='card'], "
        "li"
    )

    log(
        f"Candidate person/card nodes: "
        f"{len(candidate_nodes)}"
    )

    for node in candidate_nodes:

        text = clean(
            node.get_text(
                " ",
                strip=True,
            )
        )

        if not text:
            continue

        if len(text) > 1500:
            continue

        name = None

        for selector in (
            "h1",
            "h2",
            "h3",
            "h4",
            "strong",
        ):

            heading = node.select_one(
                selector
            )

            if not heading:
                continue

            candidate = clean(
                heading.get_text(
                    " ",
                    strip=True,
                )
            )

            if looks_like_person_name(
                candidate
            ):
                name = candidate
                break

        if not name:

            for selector in (
                "a",
                "span",
                "p",
            ):

                for element in node.select(
                    selector
                )[:15]:

                    candidate = clean(
                        element.get_text(
                            " ",
                            strip=True,
                        )
                    )

                    if looks_like_person_name(
                        candidate
                    ):
                        name = candidate
                        break

                if name:
                    break

        if not name:
            continue

        role = None

        lines = [
            clean(value)
            for value in node.stripped_strings
        ]

        lines = [
            value
            for value in lines
            if value
        ]

        for line in lines:

            if line == name:
                continue

            if looks_like_role(
                line
            ):
                role = line
                break

        profile_url = None

        link = node.find(
            "a",
            href=True,
        )

        if link:

            href = str(
                link.get("href")
            )

            absolute = urljoin(
                source_url,
                href,
            )

            if is_theorg_url(
                absolute
            ):
                profile_url = normalize_url(
                    absolute
                )

        linkedin_url = None

        for anchor in node.select(
            "a[href]"
        ):

            href = str(
                anchor.get("href")
            )

            if "linkedin.com/in/" in href:
                linkedin_url = href
                break

        key = (
            name.casefold(),
            (
                role or ""
            ).casefold(),
        )

        if key in seen:
            continue

        people.append(
            {
                "name": name,
                "role": role,
                "company": company_name,
                "source_type": (
                    "third_party_public"
                ),
                "source_url": source_url,
                "profile_url": profile_url,
                "linkedin_url": linkedin_url,
                "evidence": text[:1200],
            }
        )

        seen.add(
            key
        )

        if len(people) >= MAX_PEOPLE_PER_PAGE:
            break

    log(
        f"People extracted: "
        f"{len(people)}"
    )

    return people
"""


# ============================================================
# DISCOVERY
# ============================================================

def discover_theorg_people(
    company_name: str,
    *,
    headed: bool = False,
) -> dict[str, Any]:

    company_name = company_name.strip()

    if not company_name:
        raise ValueError(
            "company_name cannot be empty"
        )

    log("=" * 70)
    log(
        f"THE ORG DISCOVERY: "
        f"{company_name}"
    )
    log("=" * 70)

    discovered_pages: dict[
        str,
        list[dict[str, Any]]
    ] = {}

    ranked_urls: dict[
        str,
        SearchResult
    ] = {}

    # ========================================================
    # STEP 1 — DIRECT SOURCES FIRST
    # ========================================================

    direct_urls = (
        get_direct_theorg_urls(
            company_name
        )
    )

    if direct_urls:

        log(
            "Direct The Org source(s) "
            "configured."
        )

        for url in direct_urls:

            log(
                f"DIRECT SOURCE: {url}"
            )

            ranked_urls[
                url
            ] = SearchResult(
                title=(
                    f"{company_name} "
                    f"The Org"
                ),
                url=url,
                snippet=(
                    "Configured direct "
                    "public The Org source"
                ),
                score=1000.0,
            )

    # ========================================================
    # STEP 2 — SEARCH ONLY IF NECESSARY
    # ========================================================
    #
    # For QIMA the direct URL above means Bing is not needed.
    #
    # For other companies with no configured direct URL,
    # Bing becomes the discovery fallback.
    # ========================================================

    if not direct_urls:

        log(
            "No direct The Org source "
            "configured."
        )

        query_specs = (
            build_bing_queries(
                company_name
            )
        )

        for query_type, query in query_specs:

            log(
                f"Searching category: "
                f"{query_type}"
            )

            results = bing_search(
                query,
                company_name,
                query_type,
                headed=headed,
            )

            category_results = []

            for result in results:

                category_results.append(
                    {
                        "title": result.title,
                        "url": result.url,
                        "snippet": result.snippet,
                        "score": result.score,
                    }
                )

                previous = ranked_urls.get(
                    result.url
                )

                if (
                    previous is None
                    or result.score
                    > previous.score
                ):
                    ranked_urls[
                        result.url
                    ] = result

            discovered_pages[
                query_type
            ] = category_results

        # ----------------------------------------------------
        # Best-effort organization URL fallback.
        # ----------------------------------------------------

        if not ranked_urls:

            slug = company_slug(
                company_name
            )

            likely_org_url = (
                f"https://theorg.com/org/"
                f"{slug}"
            )

            log(
                "Bing returned no usable "
                "The Org URL."
            )

            log(
                f"Trying likely organization "
                f"URL: {likely_org_url}"
            )

            ranked_urls[
                likely_org_url
            ] = SearchResult(
                title=company_name,
                url=likely_org_url,
                snippet=None,
                score=25.0,
            )

    else:

        discovered_pages[
            "direct"
        ] = [
            {
                "title": (
                    f"{company_name} "
                    f"The Org"
                ),
                "url": url,
                "snippet": (
                    "Configured direct "
                    "public source"
                ),
                "score": 1000.0,
            }
            for url in direct_urls
        ]

    # ========================================================
    # GLOBAL RANKING
    # ========================================================

    ranked_results = sorted(
        ranked_urls.values(),
        key=lambda item: item.score,
        reverse=True,
    )

    ranked_results = ranked_results[
        :MAX_PAGES_TO_OPEN
    ]

    log(
        f"Pages selected to open: "
        f"{len(ranked_results)}"
    )

    for index, result in enumerate(
        ranked_results,
        start=1,
    ):

        log(
            f"OPEN #{index} "
            f"[{result.score:.1f}] "
            f"{result.title}"
        )

        log(
            f"  {result.url}"
        )

    # ========================================================
    # OPEN THE ORG PAGES
    # ========================================================

    people: list[
        dict[str, Any]
    ] = []

    seen_people: set[
        tuple[str, str]
    ] = set()

    page_errors: list[
        dict[str, Any]
    ] = []

    for result in ranked_results:

        try:

            html, final_url = (
                fetch_theorg_page(
                    result.url,
                    headed=headed,
                )
            )

            page_people = (
                extract_people_from_theorg_page(
                    html,
                    final_url,
                    company_name,
                )
            )

            log(
                f"People extracted from "
                f"{final_url}: "
                f"{len(page_people)}"
            )

            for person in page_people:

                name = (
                    person.get(
                        "name"
                    )
                    or ""
                )

                role = (
                    person.get(
                        "role"
                    )
                    or ""
                )

                key = (
                    name.casefold(),
                    role.casefold(),
                )

                if key in seen_people:
                    continue

                person[
                    "discovered_as"
                ] = "theorg"

                person[
                    "search_result_score"
                ] = result.score

                people.append(
                    person
                )

                seen_people.add(
                    key
                )

        except Exception as exc:

            error(
                f"Failed to process "
                f"{result.url}: "
                f"{exc}"
            )

            page_errors.append(
                {
                    "url": result.url,
                    "error": str(exc),
                }
            )

    # ========================================================
    # FINAL RESULT
    # ========================================================

    result = {
        "company": company_name,
        "source": "theorg",
        "search_engine": (
            "direct"
            if direct_urls
            else "bing"
        ),
        "search_queries": (
            {
                query_type: query
                for query_type, query
                in build_bing_queries(
                    company_name
                )
            }
            if not direct_urls
            else {}
        ),
        "pages": discovered_pages,
        "selected_pages": [
            {
                "title": item.title,
                "url": item.url,
                "score": item.score,
            }
            for item in ranked_results
        ],
        "people": people,
        "errors": page_errors,
        "counts": {
            "pages_found": len(
                ranked_urls
            ),
            "pages_opened": len(
                ranked_results
            ),
            "people": len(people),
            "errors": len(
                page_errors
            ),
        },
    }

    log("=" * 70)
    log(
        f"FINAL PEOPLE: "
        f"{len(people)}"
    )
    log(
        f"PAGE ERRORS: "
        f"{len(page_errors)}"
    )
    log("=" * 70)

    return result


# ============================================================
# DIRECT TEST
# ============================================================

if __name__ == "__main__":

    result = discover_theorg_people(
        "QIMA",
        headed=False,
    )

    print()
    print("=" * 70)
    print("FINAL RESULT")
    print("=" * 70)

    print(
        f"Company: "
        f"{result['company']}"
    )

    print(
        f"Mode: "
        f"{result['search_engine']}"
    )

    print(
        f"Pages found: "
        f"{result['counts']['pages_found']}"
    )

    print(
        f"Pages opened: "
        f"{result['counts']['pages_opened']}"
    )

    print(
        f"People: "
        f"{result['counts']['people']}"
    )

    print()

    for person in result["people"]:

        print(
            f"- {person['name']}"
            f" | {person.get('role')}"
        )

        if person.get(
            "profile_url"
        ):
            print(
                f"  {person['profile_url']}"
            )

        if person.get(
            "linkedin_url"
        ):
            print(
                f"  LinkedIn: "
                f"{person['linkedin_url']}"
            )