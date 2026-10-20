from __future__ import annotations

from typing import Any

from bs4 import BeautifulSoup

from sources.website import fetch_page


def scrape_board(url: str) -> list[dict[str, Any]]:
    print("=" * 70)
    print("[GOV][BOARD] START")
    print("=" * 70)
    print(f"[GOV][BOARD] URL: {url}")

    html, final_url = fetch_page(
        url,
        headed=True,
    )

    soup = BeautifulSoup(
        html,
        "html.parser",
    )

    # ========================================================
    # APPLUS-SPECIFIC STRUCTURE
    #
    # The Applus group-management page exposes:
    #
    # <ul id="listadoManagement">
    #   <li>
    #     <div class="imagenManagement">...</div>
    #     <div class="dataManagement">
    #       <span class="name">...</span>
    #       <span class="position">...</span>
    #     </div>
    #   </li>
    # </ul>
    #
    # This is much more reliable than generic heuristics.
    # ========================================================

    applus_list = soup.select_one(
        "#listadoManagement"
    )

    if applus_list:

        print(
            "[GOV][BOARD][APPLUS] "
            "Detected Applus management structure"
        )

        records: list[dict[str, Any]] = []
        seen: set[str] = set()

        cards = applus_list.select(
            "li"
        )

        print(
            f"[GOV][BOARD][APPLUS] "
            f"Management cards found: {len(cards)}"
        )

        for card in cards:

            name_node = card.select_one(
                ".dataManagement .name"
            )

            if not name_node:
                continue

            name = (
                name_node.get_text(
                    " ",
                    strip=True,
                )
                .strip()
            )

            if not name:
                continue

            # ------------------------------------------------
            # Applus can have multiple .position elements.
            # Some are empty. Keep all non-empty positions.
            # ------------------------------------------------

            position_nodes = card.select(
                ".dataManagement .position"
            )

            positions = []

            for position_node in position_nodes:

                position = (
                    position_node.get_text(
                        " ",
                        strip=True,
                    )
                    .strip()
                )

                if position and position not in positions:
                    positions.append(
                        position
                    )

            if not positions:
                continue

            role = " | ".join(
                positions
            )

            # ------------------------------------------------
            # Bio
            # ------------------------------------------------

            biography_node = card.select_one(
                ".biography"
            )

            biography = None

            if biography_node:

                biography = (
                    biography_node.get_text(
                        " ",
                        strip=True,
                    )
                )

            # ------------------------------------------------
            # Image
            # ------------------------------------------------

            image_url = None

            image = card.select_one(
                ".imagenManagement img"
            )

            if image:

                src = (
                    image.get("src")
                    or image.get("data-src")
                )

                if src:

                    from urllib.parse import urljoin

                    image_url = urljoin(
                        final_url,
                        str(src),
                    )

            # ------------------------------------------------
            # Profile URL
            #
            # Applus currently uses expandable biographies
            # rather than separate profile pages.
            # ------------------------------------------------

            profile_url = None

            record = {
                "name": name,
                "role": role,
                "scope": "management",
                "source_url": url,
                "profile_url": profile_url,
                "image_url": image_url,
                "biography": biography,
                "evidence": (
                    f"{name} {role}"
                ),
            }

            key = name.casefold()

            if key in seen:
                continue

            seen.add(
                key
            )

            records.append(
                record
            )

            print(
                f"[GOV][BOARD][APPLUS] "
                f"{name} | {role}"
            )

        print()
        print(
            f"[GOV][BOARD][APPLUS] "
            f"Final management records: "
            f"{len(records)}"
        )
        print("=" * 70)

        return records

    # ========================================================
    # FALLBACK — Existing generic governance scraper
    # ========================================================

    print(
        "[GOV][BOARD] Applus structure not detected; "
        "using generic people extractor."
    )

    from .scraper import extract_people

    people = extract_people(
        url,
        role_scope="board",
    )

    results = []

    for person in people:

        role = (
            person.get("role")
            or ""
        ).lower()

        if (
            "director" in role
            or "chair" in role
        ):

            results.append(
                person
            )

    print(
        f"[GOV][BOARD] "
        f"Final directors/chairs: "
        f"{len(results)}"
    )

    print("=" * 70)

    return results