"""X-first social intelligence collector for RivalMap.

Examples (run from backend/):
  python social_x_scraper.py                         # safe dry-run
  python social_x_scraper.py --execute --verify-only # verify stored handles through X API
  python social_x_scraper.py --execute               # verify accounts + collect enabled timelines
  python social_x_scraper.py --execute --include-mentions --max-total-posts 100 --budget-usd 1.50

The collector calls only official X API v2 endpoints. It does not automate X's
website, dismiss sign-in overlays, or attempt to access restricted content.
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timedelta, timezone
from typing import Any

from engines.social.x_api import XAPIClient, XAPIError, estimated_max_cost_usd, normalize_post
from persistence.social import (
    finish_collection_run,
    start_collection_run,
    update_profile_result,
    upsert_social_posts,
)
from supabase_client import get_supabase


MENTION_TERMS: dict[str, str] = {
    "applus": '("Applus+" OR Applus)',
    "bureau-veritas": '("Bureau Veritas" OR BureauVeritas)',
    "cotecna": '"Cotecna"',
    "dekra": '"DEKRA"',
    "intertek": '"Intertek"',
    "kiwa": '"Kiwa" (testing OR inspection OR certification)',
    "mistrasgroup": '("MISTRAS Group" OR MISTRASGroup)',
    "sgs": '("SGS" OR "Société Générale de Surveillance")',
    "tuv-rheinland": '("TÜV Rheinland" OR TUVRheinland)',
    "tuv-sud": '("TÜV SÜD" OR "TUV SUD" OR TUVSUD)',
}


def _iso_utc(value: datetime) -> str:
    return value.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _read_tracked_competitors(supabase) -> list[dict[str, Any]]:
    response = (
        supabase.table("competitors")
        .select("id,organization_id,name,slug,domain,is_tracked,status,scraping_urls")
        .eq("is_tracked", True)
        .execute()
    )
    rows = response.data or []
    return [row for row in rows if row.get("id") and row.get("organization_id")]


def _read_social_profiles(supabase) -> list[dict[str, Any]]:
    response = (
        supabase.table("social_profiles")
        .select("*")
        .eq("platform", "x")
        .execute()
    )
    return response.data or []


def _should_verify(profile: dict[str, Any], *, reverify: bool) -> bool:
    status = profile.get("verification_status") or "candidate"
    if reverify:
        return True
    if status == "not_found":
        return False
    return not bool(profile.get("x_user_id"))


def _profile_metadata(user: dict[str, Any]) -> dict[str, Any]:
    metrics = user.get("public_metrics")
    if not isinstance(metrics, dict):
        metrics = {}
    clean_metrics = {
        key: value for key, value in metrics.items()
        if key in {"followers_count", "following_count", "tweet_count", "listed_count"}
        and isinstance(value, (int, float))
    }
    return {
        "name": str(user.get("name") or "")[:300],
        "username": str(user.get("username") or "")[:30],
        "description": str(user.get("description") or "")[:1000],
        "url": str(user.get("url") or "")[:1000],
        "verified": user.get("verified"),
        "public_metrics": clean_metrics,
    }


def _mention_query(company: dict[str, Any]) -> str:
    slug = str(company.get("slug") or "").lower()
    terms = MENTION_TERMS.get(slug)
    if not terms:
        name = str(company.get("name") or "").strip().replace('"', "")
        terms = f'"{name}"' if name else ""
    if not terms:
        raise ValueError("Cannot build a search query for a competitor with no name.")
    return f"({terms}) -is:retweet"


def _validate_args(args: argparse.Namespace, parser: argparse.ArgumentParser) -> None:
    if args.max_posts_per_account < 5 or args.max_posts_per_account > 100:
        parser.error("--max-posts-per-account must be between 5 and 100.")
    if args.max_total_posts < 10 or args.max_total_posts > 1000:
        parser.error("--max-total-posts must be between 10 and 1000.")
    if args.budget_usd <= 0:
        parser.error("--budget-usd must be greater than zero.")


def run(*, args: argparse.Namespace) -> int:
    supabase = get_supabase()
    competitors = _read_tracked_competitors(supabase)
    if not competitors:
        print("[X-SOCIAL] No tracked competitors found in Supabase.")
        return 0

    competitor_by_id = {str(row["id"]): row for row in competitors}
    profiles = _read_social_profiles(supabase)
    profiles = [
        profile for profile in profiles
        if str(profile.get("competitor_id")) in competitor_by_id
        and profile.get("handle")
        and profile.get("profile_url")
    ]
    to_verify = [p for p in profiles if _should_verify(p, reverify=args.reverify_profiles)]
    enabled_profiles = [
        p for p in profiles
        if p.get("is_enabled") is True
        and p.get("verification_status") in {"official_link_verified", "regional_only"}
    ]

    max_cost = estimated_max_cost_usd(max_posts=args.max_total_posts, user_lookups=len(to_verify))

    print("[X-SOCIAL] Strategy: Supabase is the source of truth for tracked competitors and profile verification.")
    print(f"[X-SOCIAL] Tracked competitors: {len(competitors)}")
    print(f"[X-SOCIAL] X profile records: {len(profiles)}")
    print(f"[X-SOCIAL] Profiles needing API verification: {len(to_verify)}")
    print(f"[X-SOCIAL] Timeline-enabled official/regional profiles: {len(enabled_profiles)}")
    print(f"[X-SOCIAL] Collection plan: max {args.max_total_posts} post reads, max {len(to_verify)} profile lookups.")
    print(f"[X-SOCIAL] Estimated upper bound: USD {max_cost:.4f}; current X developer pricing can change.")
    print("[X-SOCIAL] Access strategy: official X API only; no popup-removal or website automation.")

    if max_cost > args.budget_usd:
        print(
            f"[X-SOCIAL] STOP: estimated upper bound USD {max_cost:.4f} exceeds "
            f"--budget-usd USD {args.budget_usd:.4f}. Lower caps or raise the budget explicitly."
        )
        return 2

    if not args.execute:
        print("[X-SOCIAL] DRY RUN: no X API requests and no database writes were made.")
        if args.include_mentions:
            print("[X-SOCIAL] Public mention searches are enabled for the next --execute run.")
        for profile in profiles:
            comp = competitor_by_id[str(profile["competitor_id"])]
            print(
                "  - "
                + f"{comp.get('name')} | @{profile['handle']} | {profile.get('profile_url')} "
                + f"| status={profile.get('verification_status')} | enabled={profile.get('is_enabled')}"
            )
        print("[X-SOCIAL] Add X_BEARER_TOKEN to backend/.env, review the profile registry, then pass --execute.")
        return 0

    try:
        client = XAPIClient()
    except ValueError as exc:
        print(f"[X-SOCIAL] {exc}")
        print("[X-SOCIAL] No X API calls were made.")
        return 2

    errors: list[str] = []
    profiles_checked = 0
    to_verify = [
        p for p in profiles
        if _should_verify(p, reverify=args.reverify_profiles)
    ]

    for profile in to_verify:
        handle = str(profile["handle"])
        try:
            user = client.user_by_username(handle)
            profiles_checked += 1
            if user is None:
                update_profile_result(
                    supabase,
                    str(profile["id"]),
                    status="not_found",
                    enabled=False,
                    metadata={"last_lookup": "X API returned 404"},
                )
                print(f"[X-SOCIAL][VERIFY] @{handle}: no matching X account (HTTP 404).")
                continue

            old_status = profile.get("verification_status") or "candidate"
            if old_status in {"official_link_verified", "regional_only"}:
                new_status = old_status
                enabled = True
            else:
                new_status = "profile_exists"
                # A live profile does not by itself prove company ownership.
                enabled = False
            update_profile_result(
                supabase,
                str(profile["id"]),
                status=new_status,
                x_user_id=str(user.get("id") or "") or None,
                metadata=_profile_metadata(user),
                enabled=enabled,
            )
            print(
                f"[X-SOCIAL][VERIFY] @{handle}: profile exists as "
                f"{user.get('name') or user.get('username')}; status={new_status}, enabled={enabled}."
            )
        except XAPIError as exc:
            errors.append(f"verify @{handle}: {exc}")
            if exc.status_code == 401:
                print("[X-SOCIAL] X API returned HTTP 401; check X_BEARER_TOKEN. Stopping to prevent repeated failed requests.")
                return 2
            print(f"[X-SOCIAL][VERIFY] @{handle}: {exc}")
        except Exception as exc:
            errors.append(f"verify @{handle}: {type(exc).__name__}: {exc}")
            print(f"[X-SOCIAL][VERIFY] @{handle}: unexpected failure ({type(exc).__name__}).")

    if args.verify_only:
        final_status = "partial" if errors else "succeeded"
        org_ids = sorted({str(c["organization_id"]) for c in competitors})
        for org_id in org_ids:
            try:
                run_id = start_collection_run(
                    supabase,
                    organization_id=org_id,
                    competitor_id=None,
                    mode="verify_profiles",
                    requested_limit=0,
                    estimated_cost_usd=estimated_max_cost_usd(max_posts=0, user_lookups=len(to_verify)),
                    config={"profiles_checked": profiles_checked, "execute": True},
                )
                finish_collection_run(
                    supabase,
                    run_id,
                    status=final_status,
                    profiles_checked=profiles_checked,
                    error_message="; ".join(errors) if errors else None,
                )
            except Exception as exc:
                print(f"[X-SOCIAL] Could not record verification run: {type(exc).__name__}")
        print(f"[X-SOCIAL] Verification complete. Checked {profiles_checked} profile(s); failures={len(errors)}.")
        return 1 if errors else 0

    # Refresh after profile verification; only reviewed official/regional profiles
    # with enabled=true are collected from timelines.
    profiles = _read_social_profiles(supabase)
    profiles = [
        p for p in profiles
        if str(p.get("competitor_id")) in competitor_by_id
        and p.get("platform") == "x"
        and p.get("is_enabled") is True
        and p.get("verification_status") in {"official_link_verified", "regional_only"}
        and p.get("x_user_id")
    ]

    remaining_posts = args.max_total_posts
    fetched_count = 0
    upsert_count = 0
    errors_for_posting = 0
    org_ids = sorted({str(c["organization_id"]) for c in competitors})

    # Profile timelines first. Company-name search later will be de-duplicated by
    # competitor + external post ID and cannot replace the timeline's attribution.
    for profile in profiles:
        if remaining_posts < 5:
            break
        competitor = competitor_by_id[str(profile["competitor_id"])]
        org_id = str(competitor["organization_id"])
        comp_id = str(competitor["id"])
        handle = str(profile["handle"])
        user_limit = min(args.max_posts_per_account, remaining_posts)
        if user_limit < 5:
            break

        run_id: str | None = None
        try:
            run_id = start_collection_run(
                supabase,
                organization_id=org_id,
                competitor_id=comp_id,
                mode="profile_timeline",
                requested_limit=user_limit,
                estimated_cost_usd=estimated_max_cost_usd(max_posts=user_limit, user_lookups=0),
                config={"handle": handle, "cadence": "hourly where supported"},
            )
            raw_posts = client.user_posts(str(profile["x_user_id"]), max_results=user_limit)
            local_rows = [
                normalize_post(
                    post,
                    organization_id=org_id,
                    competitor_id=comp_id,
                    source_kind="profile_timeline",
                    username_fallback=handle,
                )
                for post in raw_posts
                if post.get("id")
            ]
            fetched_count += len(local_rows)
            remaining_posts -= len(local_rows)
            written = upsert_social_posts(supabase, local_rows)
            upsert_count += written
            finish_collection_run(
                supabase,
                run_id,
                status="succeeded",
                posts_fetched=len(local_rows),
                posts_upserted=written,
            )
            print(f"[X-SOCIAL][TIMELINE] {competitor.get('name')} @{handle}: fetched={len(local_rows)}.")
        except Exception as exc:
            errors_for_posting += 1
            msg = f"timeline {competitor.get('name')} @{handle}: {type(exc).__name__}: {exc}"
            errors.append(msg)
            if run_id:
                try:
                    finish_collection_run(supabase, run_id, status="failed", error_message=msg)
                except Exception:
                    pass
            print(f"[X-SOCIAL][TIMELINE] {msg}")

    if args.include_mentions and remaining_posts >= 10:
        start_time = _iso_utc(datetime.now(timezone.utc) - timedelta(hours=max(1, args.mention_lookback_hours)))
        for competitor in competitors:
            if remaining_posts < 10:
                break
            org_id = str(competitor["organization_id"])
            comp_id = str(competitor["id"])
            try:
                query = _mention_query(competitor)
            except ValueError as exc:
                errors.append(str(exc))
                continue

            page_limit = min(100, max(10, remaining_posts))
            run_id: str | None = None
            try:
                run_id = start_collection_run(
                    supabase,
                    organization_id=org_id,
                    competitor_id=comp_id,
                    mode="public_mention_search",
                    requested_limit=page_limit,
                    estimated_cost_usd=estimated_max_cost_usd(max_posts=page_limit, user_lookups=0),
                    query_text=query,
                    config={"lookback_hours": args.mention_lookback_hours},
                )
                payload = client.recent_search(query, max_results=page_limit, start_time=start_time)
                raw_posts = payload.get("data") or []
                includes = payload.get("includes") or {}
                local_rows = [
                    normalize_post(
                        post,
                        organization_id=org_id,
                        competitor_id=comp_id,
                        source_kind="public_mention_search",
                        includes=includes,
                    )
                    for post in raw_posts
                    if isinstance(post, dict) and post.get("id")
                ]
                fetched_count += len(local_rows)
                remaining_posts -= len(local_rows)
                written = upsert_social_posts(supabase, local_rows)
                upsert_count += written
                finish_collection_run(
                    supabase,
                    run_id,
                    status="succeeded",
                    posts_fetched=len(local_rows),
                    posts_upserted=written,
                )
                print(
                    f"[X-SOCIAL][MENTIONS] {competitor.get('name')}: "
                    f"fetched={len(local_rows)} query={query}"
                )
            except Exception as exc:
                errors_for_posting += 1
                msg = f"mention search {competitor.get('name')}: {type(exc).__name__}: {exc}"
                errors.append(msg)
                if run_id:
                    try:
                        finish_collection_run(supabase, run_id, status="failed", error_message=msg)
                    except Exception:
                        pass
                print(f"[X-SOCIAL][MENTIONS] {msg}")

    if errors:
        print(f"[X-SOCIAL] Finished with {len(errors)} error(s); other accounts continued.")
        print("[X-SOCIAL] Error summaries:")
        for item in errors[:20]:
            print(f"  - {item[:400]}")
    print(
        f"[X-SOCIAL] Done. profiles_checked={profiles_checked}, "
        f"posts_fetched={fetched_count}, post-row upserts attempted={upsert_count}."
    )
    if not profiles and not args.include_mentions:
        print("[X-SOCIAL] No enabled X accounts remain. Add/verify accounts or use --include-mentions.")
    return 1 if errors else 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect competitor X posts into RivalMap Supabase.")
    parser.add_argument("--execute", action="store_true", help="Actually call X API and write Supabase; without this, dry-run.")
    parser.add_argument("--verify-only", action="store_true", help="Verify stored X handles via API; do not collect posts.")
    parser.add_argument("--reverify-profiles", action="store_true", help="Repeat profile lookups even when an X user ID is cached.")
    parser.add_argument("--include-mentions", action="store_true", help="Search recent public posts mentioning each tracked competitor.")
    parser.add_argument("--max-posts-per-account", type=int, default=20)
    parser.add_argument("--max-total-posts", type=int, default=100)
    parser.add_argument("--mention-lookback-hours", type=int, default=24)
    parser.add_argument("--budget-usd", type=float, default=1.50)
    args = parser.parse_args()
    _validate_args(args, parser)
    if args.mention_lookback_hours < 1 or args.mention_lookback_hours > 168:
        parser.error("--mention-lookback-hours must be between 1 and 168.")
    try:
        exit_code = run(args=args)
    except Exception as exc:
        print(f"[X-SOCIAL] Fatal error: {type(exc).__name__}: {exc}", file=sys.stderr)
        print("[X-SOCIAL] Verify migration 005_social_intelligence.sql and server-only credentials.", file=sys.stderr)
        exit_code = 2
    raise SystemExit(exit_code)


if __name__ == "__main__":
    main()
