from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from engines.governance.board import scrape_board
from engines.governance.executives import scrape_executives
from engines.governance.shareholders import scrape_shareholders
from engines.linkedin.jobs import scrape_jobs
from engines.linkedin.posts import scrape_posts
from engines.news.acquisitions import scrape_acquisitions
from engines.news.announcements import scrape_announcements
from engines.news.news import scrape_listing

BASE_DIR = Path(__file__).resolve().parent
CONFIG_DIR = BASE_DIR / "config" / "companies"
OUTPUT_DIR = BASE_DIR / "output"


def load_company(name: str) -> dict[str, Any]:
    key = name.lower().replace(" ", "_").replace("-", "_")
    path = CONFIG_DIR / f"{key}.json"
    if not path.exists():
        raise FileNotFoundError(f"Company config not found: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def run_company(config: dict[str, Any], *, headed: bool = False) -> dict[str, Any]:
    name = config["name"]
    linkedin = config.get("linkedin", {})
    governance = config.get("governance", {})
    news = config.get("news", {})
    result: dict[str, Any] = {"company": name, "linkedin": {}, "governance": {}, "news": {}}

    if linkedin.get("company_url"):
        result["linkedin"]["posts"] = scrape_posts(linkedin["company_url"], quantity=20, headed=headed)
    else:
        result["linkedin"]["posts"] = []

    job_query = linkedin.get("job_query", {})
    if job_query.get("location") and job_query.get("title"):
        result["linkedin"]["jobs"] = scrape_jobs(
            company=name,
            location=job_query["location"],
            title=job_query["title"],
            quantity=int(job_query.get("quantity", 10)),
            headed=headed,
        )
    else:
        result["linkedin"]["jobs"] = []

    boards = []
    for url in governance.get("board_urls", []):
        boards.extend(scrape_board(url))
    executives = []
    for url in governance.get("executive_urls", []):
        executives.extend(scrape_executives(url))
    shareholders = []
    for url in governance.get("shareholder_urls", []):
        shareholders.extend(scrape_shareholders(url))
    result["governance"] = {"board": boards, "executives": executives, "shareholders": shareholders}

    result["news"]["items"] = []
    result["news"]["acquisitions"] = []
    result["news"]["announcements"] = []
    for url in news.get("news_urls", []):
        result["news"]["items"].extend(scrape_listing(url, kind="news"))
    for url in news.get("acquisition_urls", []):
        result["news"]["acquisitions"].extend(scrape_acquisitions(url))
    for url in news.get("announcement_urls", []):
        result["news"]["announcements"].extend(scrape_announcements(url))

    return result


def _persist_via_dispatcher(
    config: dict[str, Any],
    competitor_id: str,
    organization_id: str,
) -> None:
    """
    Optional second pass: persist results to Supabase using the dispatcher.
    Called only when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.
    The existing run_company() output (JSON file) is always written first.
    This function is additive — it never modifies the CLI output path.
    """
    try:
        from supabase_client import get_supabase, is_supabase_configured
        from dispatcher import run_engine, registry

        if not is_supabase_configured():
            return

        supabase = get_supabase()
        print("\n[MAIN] Supabase configured — persisting via dispatcher…")

        for engine_id in registry.all_ids():
            result = run_engine(
                engine_id=engine_id,
                competitor_config=config,
                organization_id=organization_id,
                competitor_id=competitor_id,
                supabase=supabase,
            )
            status = "ok" if result["ok"] else "failed"
            print(f"[MAIN]   {engine_id}: {status} | records={result['total']} | counts={result['counts']}")

    except Exception as exc:
        print(f"[MAIN] Supabase persist failed (JSON output still saved): {exc}")


def main() -> None:
    parser = argparse.ArgumentParser(description="RivalMap intelligence crawlers")
    parser.add_argument("--company", required=True)
    parser.add_argument("--headed", action="store_true")
    parser.add_argument(
        "--competitor-id",
        default=None,
        help="Supabase competitor UUID (required for DB persistence)"
    )
    parser.add_argument(
        "--org-id",
        default=None,
        help="Supabase organization UUID (required for DB persistence)"
    )
    args = parser.parse_args()

    config = load_company(args.company)

    # ── Existing path: scrape and write JSON ───────────────────────────────────
    result = run_company(config, headed=args.headed)
    target_dir = OUTPUT_DIR / args.company.lower().replace(" ", "_")
    target_dir.mkdir(parents=True, exist_ok=True)
    path = target_dir / "company_intelligence.json"
    path.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    print(f"\nSaved: {path}")

    # ── Optional: persist to Supabase via dispatcher ───────────────────────────
    if args.competitor_id and args.org_id:
        _persist_via_dispatcher(config, args.competitor_id, args.org_id)
    else:
        # Auto-detect: if Supabase is configured but no IDs given, print hint
        try:
            from supabase_client import is_supabase_configured
            if is_supabase_configured():
                print(
                    "\n[MAIN] Hint: Supabase is configured. "
                    "Pass --competitor-id and --org-id to persist results to DB."
                )
        except ImportError:
            pass


if __name__ == "__main__":
    main()
