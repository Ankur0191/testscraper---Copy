from __future__ import annotations

import re
from typing import Any

from bs4 import BeautifulSoup

from sources.website import fetch_page


# Match the shareholder name immediately before:
#   , with XX.XX%
#
# The first SGS shareholder is special because its legal
# ownership description contains commas and parentheses.
SHAREHOLDER_PATTERN = re.compile(
    r"""
    (?P<name>
        Groupe\ Bruxelles\ Lambert
        (?:\s*\([^)]*\))?
        |
        UBS\ Fund\ Management\ \(Switzerland\)\ AG
        |
        BlackRock\ Inc\.
        |
        Swisscanto\ Fondsleitung\ AG
    )
    \s*,?\s*
    with\s+
    (?P<percentage>\d+(?:\.\d+)?)%
    """,
    re.IGNORECASE | re.VERBOSE,
)


def _clean(value: str | None) -> str | None:
    if not value:
        return None

    return re.sub(
        r"\s+",
        " ",
        value,
    ).strip() or None


def _find_best_content_block(
    soup: BeautifulSoup,
) -> str | None:
    candidates: list[str] = []

    for element in soup.select("p"):
        text = _clean(
            element.get_text(
                " ",
                strip=True,
            )
        )

        if not text:
            continue

        lower = text.lower()

        if (
            "shareholders" in lower
            and "share capital" in lower
            and "%" in text
        ):
            candidates.append(text)

    if not candidates:
        return None

    return min(
        candidates,
        key=len,
    )


def scrape_shareholders(
    url: str,
) -> list[dict[str, Any]]:
    print()
    print("=" * 70)
    print("[GOV][SHAREHOLDERS][SGS] START")
    print("=" * 70)
    print(
        f"[GOV][SHAREHOLDERS][SGS] URL: {url}"
    )

    html, final_url = fetch_page(
        url,
        headed=True,
    )

    print(
        f"[GOV][SHAREHOLDERS][SGS] "
        f"HTML size: {len(html):,}"
    )

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    for tag in soup.select(
        "script, style, noscript, svg"
    ):
        tag.decompose()

    paragraph = _find_best_content_block(
        soup
    )

    if not paragraph:
        print(
            "[GOV][SHAREHOLDERS][SGS] "
            "No shareholder disclosure paragraph found."
        )
        return []

    print(
        "[GOV][SHAREHOLDERS][SGS] "
        f"Disclosure length: {len(paragraph)}"
    )

    print(
        "[GOV][SHAREHOLDERS][SGS] "
        f"Disclosure: {paragraph}"
    )

    # ---------------------------------------------------------
    # As-of date
    # ---------------------------------------------------------

    as_of_match = re.search(
        r"as\s+at\s+"
        r"(\d{1,2}\s+\w+\s+\d{4})",
        paragraph,
        flags=re.IGNORECASE,
    )

    as_of = (
        as_of_match.group(1)
        if as_of_match
        else None
    )

    # ---------------------------------------------------------
    # Shareholders
    # ---------------------------------------------------------

    results: list[dict[str, Any]] = []

    for match in SHAREHOLDER_PATTERN.finditer(
        paragraph
    ):
        name = _clean(
            match.group("name")
        )

        if not name:
            continue

        percentage = float(
            match.group("percentage")
        )

        if not 0 < percentage <= 100:
            continue

        results.append(
            {
                "shareholder": name,
                "percentage": percentage,
                "unit": "percent",
                "as_of": as_of,
                "source_url": url,
                "final_url": final_url,
                "evidence": _clean(
                    match.group(0)
                ),
            }
        )

    # ---------------------------------------------------------
    # Deduplicate
    # ---------------------------------------------------------

    deduped: list[dict[str, Any]] = []
    seen: set[tuple[str, float]] = set()

    for record in results:
        key = (
            record["shareholder"].casefold(),
            record["percentage"],
        )

        if key in seen:
            continue

        seen.add(key)
        deduped.append(record)

    print(
        f"[GOV][SHAREHOLDERS][SGS] "
        f"Final shareholders: {len(deduped)}"
    )

    for record in deduped:
        print(
            f"[GOV][SHAREHOLDERS][SGS] "
            f"{record['shareholder']} → "
            f"{record['percentage']}%"
        )

    print("=" * 70)

    return deduped