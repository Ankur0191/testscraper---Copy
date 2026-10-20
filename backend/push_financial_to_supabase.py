"""
RivalMap — Push Financial Data to Supabase (After Approval)
=============================================================
Reads financial_fetch_data.json produced by run_financial_fetch.py
and upserts all extracted facts into the Supabase financial tables.

Usage (from backend/):
    python push_financial_to_supabase.py

Optional flags:
    --competitor-id <uuid>   Only push data for one specific competitor
    --dry-run                Print what would be pushed, don't actually write

The script will confirm totals before writing. Type 'yes' to proceed.
"""
from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

# ── Path setup ────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

# ── Optional: load .env ───────────────────────────────────────────────────────
try:
    from dotenv import load_dotenv
    _env = BASE_DIR / ".env"
    if _env.exists():
        load_dotenv(_env)
except ImportError:
    pass

from supabase_client import get_supabase, is_supabase_configured
from normalization.financial import (
    normalize_metric_code,
    normalize_currency,
    normalize_period_type,
    get_metric_display_name,
    FinancialUnit,
    PeriodType,
)


# =============================================================================
# NORMALIZATION: convert raw extraction dict → Supabase row
# =============================================================================

def build_financial_fact_row(
    extraction: dict[str, Any],
    competitor_id: str,
    organization_id: str,
    category: str,  # "revenue" | "profitability" | "segments" | "balance_sheet"
) -> Optional[dict[str, Any]]:
    """
    Normalize one raw extraction dict into a Supabase-ready row.
    Returns None if value can't be parsed.
    """
    raw_value = extraction.get("value") or extraction.get("raw_value")
    if raw_value is None:
        return None

    # Parse the raw value string → float
    try:
        val_str = str(raw_value).replace(",", "").strip()
        # Handle scale suffixes
        scale_map = {
            "trillion": 1e12, "trillions": 1e12, "tn": 1e12, "t": 1e12,
            "billion": 1e9,  "billions": 1e9,  "bn": 1e9,  "b": 1e9,
            "million": 1e6,  "millions": 1e6,  "mn": 1e6,  "m": 1e6,
            "thousand": 1e3, "thousands": 1e3, "k": 1e3,
        }
        scale = 1.0
        for suffix, multiplier in scale_map.items():
            if val_str.lower().endswith(f" {suffix}") or val_str.lower().endswith(suffix):
                val_str = val_str.lower().replace(suffix, "").strip()
                scale = multiplier
                break
        numeric = float(val_str) * scale
    except (ValueError, TypeError):
        return None

    metric_raw = extraction.get("metric") or extraction.get("metric_name") or ""
    metric_code = normalize_metric_code(metric_raw)
    metric_name = get_metric_display_name(metric_code)

    currency = normalize_currency(extraction.get("currency"))
    period_type = normalize_period_type(extraction.get("period_type"))
    fiscal_year = extraction.get("fiscal_year")
    fiscal_period = extraction.get("fiscal_period") or "FY"

    # Determine unit
    if period_type in (PeriodType.PERCENT,) or "margin" in metric_code or "growth" in metric_code:
        unit = FinancialUnit.PERCENT.value
    elif metric_code == "employees":
        unit = FinancialUnit.COUNT.value
    else:
        unit = FinancialUnit.CURRENCY.value

    row: dict[str, Any] = {
        "competitor_id":        competitor_id,
        "organization_id":      organization_id,
        "metric_code":          metric_code,
        "metric_name":          metric_name,
        "category":             category,
        "value":                numeric,
        "unit":                 unit,
        "original_value_text":  str(raw_value),
        "currency":             currency,
        "period_type":          period_type.value if isinstance(period_type, PeriodType) else str(period_type),
        "fiscal_year":          fiscal_year,
        "fiscal_period":        fiscal_period,
        "source_id":            extraction.get("source_id"),
        "source_page":          extraction.get("source_page"),
        "source_section":       extraction.get("source_section"),
        "segment_name":         extraction.get("segment_name"),
        "geographic_region":    extraction.get("geographic_region"),
        "extraction_method":    extraction.get("extraction_method", "text_parser"),
        "confidence_score":     extraction.get("confidence_score"),
        "validation_status":    "pending",
        "crawled_at":           datetime.now(timezone.utc).isoformat(),
        "metadata":             json.dumps(extraction.get("metadata") or {}),
    }

    return row


# =============================================================================
# PUSH LOGIC
# =============================================================================

CATEGORY_MAP = {
    "revenue":       "revenue",
    "profitability": "profitability",
    "segments":      "segment",
    "balance_sheet": "balance_sheet",
}


def push_competitor_data(
    supabase,
    competitor_result: dict[str, Any],
    organization_id: str,
    *,
    dry_run: bool = False,
) -> dict[str, int]:
    competitor_id   = competitor_result["competitor_id"]
    competitor_name = competitor_result["competitor_name"]
    extractions     = competitor_result.get("extractions", {})

    counts: dict[str, int] = {}

    for raw_key, category in CATEGORY_MAP.items():
        items = extractions.get(raw_key, [])
        if not items:
            counts[raw_key] = 0
            continue

        rows = []
        for item in items:
            row = build_financial_fact_row(item, competitor_id, organization_id, category)
            if row:
                rows.append(row)

        if not rows:
            counts[raw_key] = 0
            continue

        print(f"  [{raw_key}] {len(rows)} row(s) to upsert")

        if not dry_run:
            try:
                supabase.table("financial_facts").upsert(
                    rows,
                    on_conflict="competitor_id,metric_code,fiscal_year,fiscal_period,segment_name,source_id",
                ).execute()
                counts[raw_key] = len(rows)
            except Exception as exc:
                print(f"  [ERROR] {raw_key}: {exc}")
                # Try table name without underscore (some schemas differ)
                try:
                    supabase.table("competitor_financial_facts").upsert(
                        rows,
                        on_conflict="competitor_id,metric_code,fiscal_year,fiscal_period,segment_name,source_id",
                    ).execute()
                    counts[raw_key] = len(rows)
                    print(f"  [RETRY OK] Wrote to competitor_financial_facts")
                except Exception as exc2:
                    print(f"  [FAILED] Could not push {raw_key}: {exc2}")
                    counts[raw_key] = 0
        else:
            counts[raw_key] = len(rows)

    return counts


# =============================================================================
# MAIN
# =============================================================================

def main() -> None:
    parser = argparse.ArgumentParser(description="Push financial data to Supabase")
    parser.add_argument(
        "--competitor-id", default=None,
        help="Only push data for this competitor UUID"
    )
    parser.add_argument(
        "--dry-run", action="store_true",
        help="Print what would be pushed without writing to Supabase"
    )
    args = parser.parse_args()

    data_path = BASE_DIR / "financial_fetch_data.json"
    if not data_path.exists():
        print(f"[ERROR] {data_path} not found.")
        print("        Run:  python run_financial_fetch.py  first.")
        sys.exit(1)

    with open(data_path, encoding="utf-8") as f:
        all_results: list[dict] = json.load(f)

    # Filter by competitor-id if specified
    if args.competitor_id:
        all_results = [r for r in all_results if r.get("competitor_id") == args.competitor_id]
        if not all_results:
            print(f"[ERROR] No data found for competitor_id={args.competitor_id}")
            sys.exit(1)

    # Count totals
    total_facts = sum(
        r.get("counts", {}).get("total", 0) for r in all_results
        if r.get("status") in ("ok",)
    )
    eligible = [r for r in all_results if r.get("status") == "ok"]

    print("=" * 60)
    print("  RivalMap -- Push Financial Data to Supabase")
    if args.dry_run:
        print("  *** DRY RUN MODE -- nothing will be written ***")
    print("=" * 60)
    print(f"  Competitors with data : {len(eligible)}")
    print(f"  Total facts to push   : {total_facts}")
    print("=" * 60)
    for r in all_results:
        c = r.get("counts", {})
        print(
            f"  {r['competitor_name']:<30} "
            f"rev={c.get('revenue',0)}  "
            f"prof={c.get('profitability',0)}  "
            f"seg={c.get('segments',0)}  "
            f"bal={c.get('balance_sheet',0)}"
        )
    print("=" * 60)

    if not eligible:
        print("[WARN] No competitors have extracted data to push. Exiting.")
        sys.exit(0)

    if not args.dry_run:
        confirm = input("\nType 'yes' to push to Supabase, anything else to cancel: ").strip().lower()
        if confirm != "yes":
            print("[CANCELLED] Nothing was written.")
            sys.exit(0)

    if not is_supabase_configured():
        print("[ERROR] Supabase not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env")
        sys.exit(1)

    supabase = get_supabase()

    # We need organization_id for each competitor — fetch from Supabase
    print("\n[INFO] Fetching organization_id mappings from Supabase...")
    try:
        resp = supabase.table("competitors").select("id, organization_id").execute()
        org_map = {row["id"]: row["organization_id"] for row in (resp.data or [])}
    except Exception as exc:
        print(f"[ERROR] Could not fetch organization mapping: {exc}")
        sys.exit(1)

    grand_total = 0
    for result in eligible:
        cid  = result["competitor_id"]
        name = result["competitor_name"]
        org  = org_map.get(cid, "")
        if not org:
            print(f"\n[SKIP] {name}: organization_id not found in DB")
            continue

        print(f"\n[PUSH] {name} (org={org[:8]}...)")
        counts = push_competitor_data(supabase, result, org, dry_run=args.dry_run)
        pushed = sum(counts.values())
        grand_total += pushed
        print(f"  Pushed: {counts}  (subtotal={pushed})")

    print("\n" + "=" * 60)
    if args.dry_run:
        print(f"  [DRY RUN] Would have pushed {grand_total} total rows")
    else:
        print(f"  Successfully pushed {grand_total} financial facts to Supabase")
    print("=" * 60)


if __name__ == "__main__":
    main()
