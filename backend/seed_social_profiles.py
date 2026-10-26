"""Seed the reviewed competitor social-link registry into Supabase.

Safe by default: the script only prints the intended changes unless --apply is used.
It preserves all existing competitors.scraping_urls keys and only upserts profiles
listed in config/social_profiles_seed.json.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from supabase_client import get_supabase


BASE_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = BASE_DIR / "config" / "social_profiles_seed.json"


def load_manifest() -> dict[str, Any]:
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed RivalMap's reviewed social account registry.")
    parser.add_argument("--apply", action="store_true", help="Write changes to Supabase; default is dry-run.")
    args = parser.parse_args()

    manifest = load_manifest()
    supabase = get_supabase()
    companies = manifest.get("companies") or []
    profile_count = 0

    for company in companies:
        slug = company["slug"]
        lookup = supabase.table("competitors").select(
            "id,organization_id,name,slug,scraping_urls"
        ).eq("slug", slug).limit(1).execute()
        rows = lookup.data or []
        if not rows:
            print(f"[SOCIAL-SEED] SKIP: no Supabase competitor with slug={slug!r}")
            continue

        competitor = rows[0]
        socials = company.get("socials") or {}
        scraping_urls = competitor.get("scraping_urls") or {}
        if not isinstance(scraping_urls, dict):
            scraping_urls = {}
        merged_urls = dict(scraping_urls)
        merged_urls["socials"] = socials
        profiles = company.get("profiles") or []
        profile_count += len(profiles)

        print(
            f"[SOCIAL-SEED] {competitor['name']}: {len(socials)} platform entries, "
            f"{len(profiles)} known profile(s)"
        )

        if not args.apply:
            for profile in profiles:
                print(
                    f"  DRY-RUN {profile['platform']} {profile['profile_url']} "
                    f"status={profile['verification_status']} enabled={profile.get('is_enabled', False)}"
                )
            continue

        supabase.table("competitors").update(
            {"scraping_urls": merged_urls}
        ).eq("id", competitor["id"]).execute()

        for profile in profiles:
            row = {
                "organization_id": competitor["organization_id"],
                "competitor_id": competitor["id"],
                "platform": profile["platform"],
                "handle": profile["handle"],
                "profile_url": profile["profile_url"],
                "account_scope": profile.get("account_scope", "global"),
                "verification_status": profile.get("verification_status", "candidate"),
                "verification_source_url": profile.get("verification_source_url"),
                "verification_notes": profile.get("verification_notes"),
                "is_enabled": bool(profile.get("is_enabled", False)),
                "profile_metadata": {"seeded_from": "config/social_profiles_seed.json"},
            }
            supabase.table("social_profiles").upsert(
                row,
                on_conflict="organization_id,competitor_id,platform,handle",
            ).execute()

    if args.apply:
        print(f"[SOCIAL-SEED] Applied registry for {len(companies)} companies; {profile_count} profile upserts requested.")
    else:
        print("[SOCIAL-SEED] Dry-run only. Re-run with --apply to write changes.")


if __name__ == "__main__":
    main()
