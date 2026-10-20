from __future__ import annotations

import re
from typing import Any

from bs4 import BeautifulSoup, Tag

from sources.website import fetch_page


# ============================================================
# SGS SELECTORS
# ============================================================

SGS_EXECUTIVE_CARD_SELECTOR = (
    "a.TeaserContactUsItemComponent_o-teaser-contact-us-item-component__wrapper__w77zt"
)

SGS_EXECUTIVE_CONTENT_SELECTOR = (
    "div.ColumnContentItemComponent_o-column-content-item-component__ESHKd"
)


# ============================================================
# INTERTEK SELECTORS
# ============================================================

INTERTEK_EXECUTIVE_NAME_SELECTOR = (
    "h5.card-title"
)

INTERTEK_EXECUTIVE_ROLE_SELECTOR = (
    "h6.mb-3"
)


# ============================================================
# HELPERS
# ============================================================

def clean(
    value: str | None,
) -> str | None:

    if not value:
        return None

    value = re.sub(
        r"\s+",
        " ",
        value,
    ).strip()

    return value or None


# ============================================================
# SGS ROLE EXTRACTION
# ============================================================

def extract_description_role(
    node: Tag,
) -> str | None:

    description = node.select_one(
        "[class*='description']"
    )

    if not description:
        return None

    heading = description.find(
        ["h3", "h4", "h5"]
    )

    if heading:

        value = clean(
            heading.get_text(
                " ",
                strip=True,
            )
        )

        if value:
            return value

    text_nodes = list(
        description.stripped_strings
    )

    if text_nodes:
        return clean(
            text_nodes[0]
        )

    return None


# ============================================================
# SGS RECORD
# ============================================================

def extract_exec_record(
    node: Tag,
    source_url: str,
    final_url: str,
    section: str,
) -> dict[str, Any] | None:

    name = None
    role = None

    # --------------------------------------------------------
    # Structured SGS name attribute
    # --------------------------------------------------------

    name = clean(
        node.get("name")
    )

    # --------------------------------------------------------
    # Explicit heading fallback
    # --------------------------------------------------------

    if not name:

        heading = node.select_one(
            "h2, h3"
        )

        if heading:

            name = clean(
                heading.get_text(
                    " ",
                    strip=True,
                )
            )

    if not name:
        return None

    # --------------------------------------------------------
    # Role
    # --------------------------------------------------------

    role = extract_description_role(
        node
    )

    if not role:
        return None

    # --------------------------------------------------------
    # Profile
    # --------------------------------------------------------

    anchor = (
        node
        if node.name == "a"
        else node.find(
            "a",
            href=True,
        )
    )

    profile_url = None

    if anchor:

        href = anchor.get(
            "href"
        )

        if href:

            href = str(
                href
            )

            if href.startswith("#"):

                profile_url = (
                    final_url.split("#")[0]
                    + href
                )

            else:

                profile_url = href

    # --------------------------------------------------------
    # Evidence
    # --------------------------------------------------------

    evidence = clean(
        node.get_text(
            " ",
            strip=True,
        )
    )

    return {
        "name": name,
        "role": role,
        "scope": "executive",
        "section": section,
        "source_url": source_url,
        "profile_url": profile_url,
        "evidence": (
            evidence[:1200]
            if evidence
            else None
        ),
    }


# ============================================================
# INTERTEK RECORD
# ============================================================

def extract_intertek_exec_record(
    name_node: Tag,
    source_url: str,
    final_url: str,
    section: str,
) -> dict[str, Any] | None:

    name = clean(
        name_node.get_text(
            " ",
            strip=True,
        )
    )

    if not name:
        return None

    # --------------------------------------------------------
    # Find nearest card-like ancestor containing the h6 role.
    # --------------------------------------------------------

    card: Tag | None = None

    current: Tag | None = name_node

    for _ in range(8):

        if not current:
            break

        parent = current.parent

        if not isinstance(
            parent,
            Tag,
        ):
            break

        role_node = parent.select_one(
            INTERTEK_EXECUTIVE_ROLE_SELECTOR
        )

        if role_node:

            card = parent
            break

        current = parent

    if not card:
        return None

    # --------------------------------------------------------
    # Role
    # --------------------------------------------------------

    role_node = card.select_one(
        INTERTEK_EXECUTIVE_ROLE_SELECTOR
    )

    if not role_node:
        return None

    role = clean(
        role_node.get_text(
            " ",
            strip=True,
        )
    )

    if not role:
        return None

    # --------------------------------------------------------
    # Profile URL if available
    # --------------------------------------------------------

    profile_url = None

    anchor = card.find(
        "a",
        href=True,
    )

    if anchor:

        href = clean(
            anchor.get(
                "href"
            )
        )

        if href:

            from urllib.parse import urljoin

            profile_url = urljoin(
                final_url,
                href,
            )

    # --------------------------------------------------------
    # Evidence
    # --------------------------------------------------------

    evidence = clean(
        card.get_text(
            " ",
            strip=True,
        )
    )

    return {
        "name": name,
        "role": role,
        "scope": "executive",
        "section": section,
        "source_url": source_url,
        "profile_url": profile_url,
        "evidence": (
            evidence[:1200]
            if evidence
            else None
        ),
    }


# ============================================================
# INTERTEK SCRAPER
# ============================================================

def scrape_intertek_executives(
    html: str,
    source_url: str,
    final_url: str,
    section: str,
) -> list[dict[str, Any]]:

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    results: list[
        dict[str, Any]
    ] = []

    seen: set[str] = set()

    # --------------------------------------------------------
    # Exact structure observed on Intertek:
    #
    # <h5 class="card-title">André Lacroix</h5>
    # <h6 class="mb-3">Chief Executive Officer</h6>
    # --------------------------------------------------------

    name_nodes = soup.select(
        INTERTEK_EXECUTIVE_NAME_SELECTOR
    )

    print(
        "[GOV][EXECUTIVES][INTERTEK] "
        f"Name cards found: {len(name_nodes)}"
    )

    for name_node in name_nodes:

        record = extract_intertek_exec_record(
            name_node,
            source_url,
            final_url,
            section,
        )

        if not record:
            continue

        key = record[
            "name"
        ].casefold()

        if key in seen:
            continue

        seen.add(
            key
        )

        results.append(
            record
        )

        print(
            "[GOV][EXECUTIVES][INTERTEK] "
            f"{record['name']} | "
            f"{record['role']}"
        )

    return results


# ============================================================
# MAIN PUBLIC FUNCTION
# ============================================================

def scrape_executives(
    url: str,
    *,
    section: str | None = None,
) -> list[dict[str, Any]]:

    print()
    print("=" * 70)
    print("[GOV][EXECUTIVES] START")
    print("=" * 70)
    print(
        f"[GOV][EXECUTIVES] URL: {url}"
    )
    print(
        f"[GOV][EXECUTIVES] Section: "
        f"{section}"
    )
    print("=" * 70)

    html, final_url = fetch_page(
        url,
        headed=True,
    )

    if not html:
        return []

    # ========================================================
    # DETECT INTERTEK
    # ========================================================

    is_intertek = (
        "intertek.com"
        in final_url.lower()
        or "intertek.com"
        in url.lower()
    )

    if is_intertek:

        print(
            "[GOV][EXECUTIVES] "
            "Detected Intertek executive page"
        )

        results = scrape_intertek_executives(
            html,
            url,
            final_url,
            section or "Group Executive Committee",
        )

        print()
        print(
            "[GOV][EXECUTIVES][INTERTEK] "
            f"Final executives: "
            f"{len(results)}"
        )
        print("=" * 70)

        return results

    # ========================================================
    # SGS LOGIC
    # ========================================================

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    results: list[
        dict[str, Any]
    ] = []

    seen: set[
        tuple[str, str]
    ] = set()

    # ========================================================
    # PATTERN A — SGS executive cards
    # ========================================================

    cards = soup.select(
        SGS_EXECUTIVE_CARD_SELECTOR
    )

    print(
        "[GOV][EXECUTIVES][SGS] "
        f"Executive cards found: "
        f"{len(cards)}"
    )

    for card in cards:

        name = clean(
            card.get("name")
        )

        if not name:

            heading = card.select_one(
                "h2, h3"
            )

            if heading:

                name = clean(
                    heading.get_text(
                        " ",
                        strip=True,
                    )
                )

        if not name:
            continue

        record = extract_exec_record(
            card,
            url,
            final_url,
            section or "executive_committee",
        )

        if not record:
            continue

        key = (
            record["name"].casefold(),
            record["role"].casefold(),
        )

        if key in seen:
            continue

        results.append(
            record
        )

        seen.add(
            key
        )

        print(
            "[GOV][EXECUTIVES][SGS] "
            f"{record['name']} | "
            f"{record['role']}"
        )

    # ========================================================
    # PATTERN B — SGS biography blocks
    # ========================================================

    biography_blocks = soup.select(
        SGS_EXECUTIVE_CONTENT_SELECTOR
    )

    print(
        "[GOV][EXECUTIVES][SGS] "
        f"Biography blocks found: "
        f"{len(biography_blocks)}"
    )

    for block in biography_blocks:

        record = extract_exec_record(
            block,
            url,
            final_url,
            section or "executive_committee",
        )

        if not record:
            continue

        key = (
            record["name"].casefold(),
            record["role"].casefold(),
        )

        if key in seen:
            continue

        results.append(
            record
        )

        seen.add(
            key
        )

        print(
            "[GOV][EXECUTIVES][SGS] "
            f"{record['name']} | "
            f"{record['role']}"
        )

    print()
    print(
        "[GOV][EXECUTIVES][SGS] "
        f"Final executives: "
        f"{len(results)}"
    )

    print("=" * 70)

    return results