from __future__ import annotations

import re
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup, Tag

from sources.website import fetch_page


# ============================================================
# ROLE PATTERNS
# ============================================================

ROLE_PATTERNS: list[str] = [
    # C-suite
    "chief executive officer",
    "chief financial officer",
    "chief operating officer",
    "chief technology officer",
    "chief human resources officer",
    "chief information officer",
    "chief commercial officer",
    "chief marketing officer",
    "chief strategy officer",
    "chief legal officer",
    "chief procurement officer",
    "chief sustainability officer",
    "chief communications officer",

    "global chief executive officer",
    "global chief financial officer",
    "global chief operating officer",

    # Governance / leadership
    "chairman",
    "chairwoman",
    "chair",
    "president",

    # Directors
    "independent director",
    "non-executive director",
    "executive director",
    "director",

    # Other
    "secretary",
    "general counsel",
    "managing director",
    "vice president",
    "vice-president",
    "vp",
    "head of",
    "head",
    "officer",
    "manager",
]


# ============================================================
# ROLE ALIASES
# ============================================================

ROLE_ALIASES: dict[str, str] = {
    "ceo": "chief executive officer",
    "cfo": "chief financial officer",
    "coo": "chief operating officer",
    "cto": "chief technology officer",
    "chro": "chief human resources officer",
    "cio": "chief information officer",
    "cco": "chief commercial officer",
    "cmo": "chief marketing officer",
}


# ============================================================
# BAD NAME TOKENS
# ============================================================

BAD_NAME_TOKENS = {
    "read",
    "more",
    "learn",
    "contact",
    "about",
    "view",
    "download",
    "click",
    "menu",
    "search",
    "home",
    "careers",
    "investors",
    "news",
    "privacy",
    "cookie",
    "cookies",
    "linkedin",
    "twitter",
    "facebook",
    "instagram",
    "youtube",
    "share",
    "follow",
    "next",
    "previous",
    "close",
    "open",
}


# ============================================================
# GENERIC ROLE INDICATORS
# ============================================================

GENERIC_ROLE_WORDS = {
    "manager",
    "director",
    "president",
    "vice",
    "vp",
    "head",
    "chief",
    "officer",
    "chair",
    "chairman",
    "chairwoman",
    "founder",
    "co-founder",
    "partner",
    "secretary",
    "counsel",
    "executive",
    "lead",
    "leader",
}


# ============================================================
# HELPERS
# ============================================================

def _clean(
    value: str | None,
) -> str | None:

    if not value:
        return None

    value = re.sub(
        r"\s+",
        " ",
        value,
    )

    value = value.replace(
        "\xa0",
        " ",
    )

    value = value.strip(
        " \t\r\n|•·-:"
    )

    return value or None


def _normalize_role(
    value: str | None,
) -> str | None:

    value = _clean(value)

    if not value:
        return None

    lower = value.lower()

    # Prefer canonical aliases.
    for alias, canonical in ROLE_ALIASES.items():

        if re.search(
            rf"\b{re.escape(alias)}\b",
            lower,
        ):
            return canonical

    # Prefer the longest/specific role.
    matches = [
        role
        for role in ROLE_PATTERNS
        if role in lower
    ]

    if not matches:
        return None

    matches.sort(
        key=len,
        reverse=True,
    )

    return matches[0]


def _looks_like_generic_role(
    value: str | None,
) -> bool:

    value = _clean(value)

    if not value:
        return False

    lower = value.lower()

    words = re.findall(
        r"[a-zA-ZÀ-ÿ]+",
        lower,
    )

    if not words:
        return False

    role_hits = sum(
        1
        for word in words
        if word in GENERIC_ROLE_WORDS
    )

    # Very strong signal.
    if role_hits >= 1:
        return True

    # Explicit executive-looking phrases.
    role_phrases = (
        "business assurance",
        "customer experience",
        "customer success",
        "global functions",
        "operations",
        "commercial",
        "marketing",
        "finance",
        "legal",
        "human resources",
        "information technology",
        "technology",
        "strategy",
        "quality",
        "sales",
        "sustainability",
        "procurement",
        "audit",
    )

    return any(
        phrase in lower
        for phrase in role_phrases
    )


def _is_reasonable_name(
    value: str | None,
) -> bool:

    value = _clean(value)

    if not value:
        return False

    if len(value) < 4 or len(value) > 100:
        return False

    lower = value.lower()

    # Obvious UI/navigation text.
    if any(
        token in lower
        for token in BAD_NAME_TOKENS
    ):
        return False

    # Don't accept obvious sentences.
    if len(value.split()) > 8:
        return False

    if any(
        char in value
        for char in [
            "@",
            "{",
            "}",
            "[",
            "]",
            "<",
            ">",
        ]
    ):
        return False

    # Must contain letters.
    if not re.search(
        r"[A-Za-zÀ-ÿ]",
        value,
    ):
        return False

    # Avoid giant uppercase UI text.
    if (
        value.isupper()
        and len(value.split()) >= 3
    ):
        return False

    # Critical:
    # phrases that clearly look like job titles are not names.
    if _looks_like_generic_role(value):
        return False

    if _normalize_role(value):
        return False

    return True


# ============================================================
# PROFILE URL
# ============================================================

def _extract_profile_url(
    node: Tag,
    final_url: str,
) -> str | None:

    candidates = node.find_all(
        "a",
        href=True,
    )

    for link in candidates:

        href = str(
            link.get(
                "href",
                "",
            )
        ).strip()

        if not href:
            continue

        absolute = urljoin(
            final_url,
            href,
        )

        if absolute.startswith(
            (
                "mailto:",
                "tel:",
                "javascript:",
                "#",
            )
        ):
            continue

        return absolute

    return None


# ============================================================
# STRING LINES
# ============================================================

def _candidate_name_lines(
    node: Tag,
) -> list[str]:

    lines: list[str] = []

    for item in node.stripped_strings:

        cleaned = _clean(item)

        if (
            cleaned
            and cleaned not in lines
        ):
            lines.append(
                cleaned
            )

    return lines


# ============================================================
# ROLE FROM TEXT
# ============================================================

def _find_role_in_text(
    text: str,
) -> str | None:

    lower = text.lower()

    matches = [
        role
        for role in ROLE_PATTERNS
        if role in lower
    ]

    if not matches:
        return None

    matches.sort(
        key=len,
        reverse=True,
    )

    return matches[0]


# ============================================================
# ROLE FROM NODE
# ============================================================

def _extract_role_from_node(
    node: Tag,
) -> str | None:

    # --------------------------------------------------------
    # Explicit semantic / CSS classes.
    #
    # This is important for Applus-style markup where the
    # classes themselves describe name/position fields.
    # --------------------------------------------------------

    selectors = [
        "[class*='position']",
        "[class*='job-title']",
        "[class*='jobtitle']",
        "[class*='designation']",
        "[class*='designation-title']",
        "[class*='role']",
        "[class*='title']",
        "[class*='function']",
        "[class*='occupation']",
        "[class*='job']",

        "h2",
        "h3",
        "h4",
        "strong",
        "b",
        "p",
    ]

    for selector in selectors:

        try:
            elements = node.select(
                selector
            )
        except Exception:
            elements = []

        for element in elements:

            text = _clean(
                element.get_text(
                    " ",
                    strip=True,
                )
            )

            if not text:
                continue

            normalized = _normalize_role(
                text
            )

            if normalized:
                return text

            # Some legitimate job titles won't match ROLE_PATTERNS.
            if (
                len(text) <= 180
                and _looks_like_generic_role(
                    text
                )
            ):
                return text

    # --------------------------------------------------------
    # Text fallback.
    # --------------------------------------------------------

    return _find_role_in_text(
        _clean(
            node.get_text(
                " ",
                strip=True,
            )
        )
        or ""
    )


# ============================================================
# NAME FROM NODE
# ============================================================

def _extract_name_from_node(
    node: Tag,
    role: str | None,
) -> str | None:

    # --------------------------------------------------------
    # 1. Explicit name/person classes.
    #
    # Handles structures such as:
    #
    # <div class="...name...">
    #     John Smith
    # </div>
    #
    # <div class="...position...">
    #     Board Member
    # </div>
    # --------------------------------------------------------

    name_selectors = [
        "[class*='person-name']",
        "[class*='employee-name']",
        "[class*='leader-name']",
        "[class*='member-name']",
        "[class*='profile-name']",
        "[class*='director-name']",
        "[class*='full-name']",
        "[class*='fullname']",
        "[class*='name']",

        "h1",
        "h2",
        "h3",
        "h4",
        "strong",
        "b",
    ]

    for selector in name_selectors:

        try:
            elements = node.select(
                selector
            )
        except Exception:
            elements = []

        for element in elements:

            text = _clean(
                element.get_text(
                    " ",
                    strip=True,
                )
            )

            if not text:
                continue

            if (
                role
                and role.lower() in text.lower()
            ):
                continue

            if _normalize_role(text):
                continue

            if _looks_like_generic_role(
                text
            ):
                continue

            if _is_reasonable_name(
                text
            ):
                return text

    # --------------------------------------------------------
    # 2. Existing generic text-line fallback.
    # --------------------------------------------------------

    lines = _candidate_name_lines(
        node
    )

    for line in lines[:20]:

        lower = line.lower()

        if (
            role
            and role.lower() in lower
        ):
            continue

        if _normalize_role(line):
            continue

        if _looks_like_generic_role(
            line
        ):
            continue

        if _is_reasonable_name(
            line
        ):
            return line

    return None


# ============================================================
# NODE SIZE PROTECTION
# ============================================================

def _node_is_too_large(
    node: Tag,
) -> bool:

    text = _clean(
        node.get_text(
            " ",
            strip=True,
        )
    ) or ""

    # Huge containers are normally page sections.
    return len(text) > 1800


# ============================================================
# BUILD RECORD
# ============================================================

def _build_record(
    *,
    name: str,
    role: str,
    scope: str,
    source_url: str,
    final_url: str,
    node: Tag,
) -> dict[str, Any]:

    evidence = (
        _clean(
            node.get_text(
                " ",
                strip=True,
            )
        )
        or ""
    )

    profile_url = _extract_profile_url(
        node,
        final_url,
    )

    return {
        "name": name,
        "role": role,
        "scope": scope,
        "source_url": source_url,
        "profile_url": profile_url,
        "evidence": evidence[:1000],
    }


# ============================================================
# FIND COMPACT ANCESTOR
# ============================================================

def _find_compact_person_container(
    node: Tag,
) -> Tag | None:

    """
    Starting from a name/position element, walk upward and find
    the smallest useful container that contains both the name
    and a role.

    This helps with CMS layouts where classes identify the fields
    rather than the outer card.
    """

    current: Tag | None = node

    for _ in range(8):

        parent = (
            current.parent
            if current is not None
            else None
        )

        if not isinstance(
            parent,
            Tag,
        ):
            break

        if _node_is_too_large(
            parent
        ):
            current = parent
            continue

        text = _clean(
            parent.get_text(
                " ",
                strip=True,
            )
        )

        if not text:
            current = parent
            continue

        role = _extract_role_from_node(
            parent
        )

        name = _extract_name_from_node(
            parent,
            role,
        )

        if (
            name
            and role
        ):
            return parent

        current = parent

    return None


# ============================================================
# CLASS-AWARE DIRECT EXTRACTION
# ============================================================

def _extract_by_named_fields(
    soup: BeautifulSoup,
    *,
    source_url: str,
    final_url: str,
    role_scope: str,
) -> list[dict[str, Any]]:

    """
    Directly search for elements whose class names identify them
    as a person/name field.

    This is particularly useful for sites such as Applus where
    the markup exposes semantic CSS classes for name and position.
    """

    people: list[
        dict[str, Any]
    ] = []

    seen: set[
        tuple[str, str]
    ] = set()

    name_field_selectors = [
        "[class*='person-name']",
        "[class*='employee-name']",
        "[class*='leader-name']",
        "[class*='member-name']",
        "[class*='profile-name']",
        "[class*='director-name']",
        "[class*='full-name']",
        "[class*='fullname']",
        "[class*='name']",
    ]

    name_nodes: list[Tag] = []

    for selector in name_field_selectors:

        try:
            matched = soup.select(
                selector
            )
        except Exception:
            matched = []

        for node in matched:

            if not isinstance(
                node,
                Tag,
            ):
                continue

            if node not in name_nodes:
                name_nodes.append(
                    node
                )

    print(
        "[GOV][PEOPLE] Named-field "
        f"candidates: {len(name_nodes)}"
    )

    for name_node in name_nodes:

        name = _clean(
            name_node.get_text(
                " ",
                strip=True,
            )
        )

        if not _is_reasonable_name(
            name
        ):
            continue

        container = (
            _find_compact_person_container(
                name_node
            )
        )

        if not container:
            continue

        role = _extract_role_from_node(
            container
        )

        if not role:
            continue

        # Make sure the extracted name isn't actually the role.
        if _looks_like_generic_role(
            name
        ):
            continue

        key = (
            name.casefold(),
            role.casefold(),
        )

        if key in seen:
            continue

        record = _build_record(
            name=name,
            role=role,
            scope=role_scope,
            source_url=source_url,
            final_url=final_url,
            node=container,
        )

        people.append(
            record
        )

        seen.add(
            key
        )

    return people


# ============================================================
# MAIN PEOPLE EXTRACTION
# ============================================================

def extract_people(
    url: str,
    *,
    role_scope: str = "governance",
) -> list[dict[str, Any]]:

    print(
        f"[GOV][PEOPLE] Fetching: {url}"
    )

    html, final_url = fetch_page(
        url
    )

    if not html:

        print(
            "[GOV][PEOPLE][WARN] "
            "Empty HTML response"
        )

        return []

    print(
        f"[GOV][PEOPLE] HTML size: "
        f"{len(html):,} chars"
    )

    print(
        f"[GOV][PEOPLE] Final URL: "
        f"{final_url}"
    )

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    # ========================================================
    # Remove obvious non-content elements.
    # ========================================================

    for element in soup.select(
        "script, style, noscript, svg, iframe, "
        "nav, footer, header"
    ):
        element.decompose()

    people: list[
        dict[str, Any]
    ] = []

    seen: set[
        tuple[str, str]
    ] = set()

    # ========================================================
    # STRATEGY 1
    # Direct semantic name/position class extraction.
    #
    # This catches Applus-style markup.
    # ========================================================

    named_field_people = (
        _extract_by_named_fields(
            soup,
            source_url=url,
            final_url=final_url,
            role_scope=role_scope,
        )
    )

    for person in named_field_people:

        key = (
            person["name"].casefold(),
            person["role"].casefold(),
        )

        if key in seen:
            continue

        people.append(
            person
        )

        seen.add(
            key
        )

    print(
        f"[GOV][PEOPLE] "
        f"Named-field extraction: "
        f"{len(named_field_people)}"
    )

    # ========================================================
    # STRATEGY 2
    # Existing semantic/card extraction.
    # ========================================================

    selectors = [
        "article",
        "li",

        "[class*='person']",
        "[class*='profile']",

        "[class*='leader']",
        "[class*='leadership']",

        "[class*='executive']",
        "[class*='executive-item']",

        "[class*='director']",
        "[class*='member']",

        "[class*='management']",
        "[class*='management-item']",

        "[class*='governance']",
        "[class*='team']",

        "[class*='bio']",
        "[class*='card']",
    ]

    nodes: list[Tag] = []

    for selector in selectors:

        try:
            matched_nodes = soup.select(
                selector
            )
        except Exception:
            matched_nodes = []

        for node in matched_nodes:

            if not isinstance(
                node,
                Tag,
            ):
                continue

            nodes.append(
                node
            )

    # Deduplicate by object identity.
    unique_nodes: list[
        Tag
    ] = []

    node_ids: set[int] = set()

    for node in nodes:

        identifier = id(node)

        if identifier in node_ids:
            continue

        node_ids.add(
            identifier
        )

        unique_nodes.append(
            node
        )

    print(
        "[GOV][PEOPLE] Candidate containers: "
        f"{len(unique_nodes)}"
    )

    for node in unique_nodes:

        if _node_is_too_large(
            node
        ):
            continue

        role = _extract_role_from_node(
            node
        )

        if not role:
            continue

        name = _extract_name_from_node(
            node,
            role,
        )

        if not name:
            continue

        key = (
            name.casefold(),
            role.casefold(),
        )

        if key in seen:
            continue

        record = _build_record(
            name=name,
            role=role,
            scope=role_scope,
            source_url=url,
            final_url=final_url,
            node=node,
        )

        people.append(
            record
        )

        seen.add(
            key
        )

    # ========================================================
    # STRATEGY 3
    # Heading fallback.
    # ========================================================

    if not people:

        print(
            "[GOV][PEOPLE] "
            "Card extraction found nothing; "
            "running heading fallback..."
        )

        for heading in soup.select(
            "h1, h2, h3, h4, h5, h6"
        ):

            heading_text = _clean(
                heading.get_text(
                    " ",
                    strip=True,
                )
            )

            if not heading_text:
                continue

            # A heading that itself clearly looks like a role
            # is not a person's name.
            if _looks_like_generic_role(
                heading_text
            ):
                continue

            if not _is_reasonable_name(
                heading_text
            ):
                continue

            parent = heading.parent

            if not isinstance(
                parent,
                Tag,
            ):
                continue

            if _node_is_too_large(
                parent
            ):
                continue

            role = _extract_role_from_node(
                parent
            )

            if not role:
                continue

            name = _extract_name_from_node(
                parent,
                role,
            )

            if not name:
                continue

            key = (
                name.casefold(),
                role.casefold(),
            )

            if key in seen:
                continue

            record = _build_record(
                name=name,
                role=role,
                scope=role_scope,
                source_url=url,
                final_url=final_url,
                node=parent,
            )

            people.append(
                record
            )

            seen.add(
                key
            )

    # ========================================================
    # FINAL CLEANUP / DEDUP
    # ========================================================

    final_people: list[
        dict[str, Any]
    ] = []

    final_seen: set[
        tuple[str, str]
    ] = set()

    for person in people:

        name = _clean(
            person.get("name")
        )

        role = _clean(
            person.get("role")
        )

        if not name or not role:
            continue

        if (
            not _is_reasonable_name(
                name
            )
        ):
            continue

        if _looks_like_generic_role(
            name
        ):
            continue

        key = (
            name.casefold(),
            role.casefold(),
        )

        if key in final_seen:
            continue

        cleaned_person = {
            **person,
            "name": name,
            "role": role,
        }

        final_people.append(
            cleaned_person
        )

        final_seen.add(
            key
        )

    # ========================================================
    # LOG
    # ========================================================

    print(
        f"[GOV][PEOPLE] Extracted: "
        f"{len(final_people)}"
    )

    for person in final_people:

        print(
            "[GOV][PEOPLE] "
            f"{person['name']} "
            f"→ "
            f"{person['role']}"
        )

    return final_people