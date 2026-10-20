"""
RivalMap — Financial Engine Runner (Dry-Run / Report Mode)
============================================================
Fetches ALL competitors from Supabase, runs the financial
extractor pipeline against their IR pages, and writes a
human-readable report + machine-readable JSON.

Usage (from backend/):
    python run_financial_fetch.py

Environment (backend/.env):
    SUPABASE_URL
    SUPABASE_SERVICE_ROLE_KEY

Output:
    financial_fetch_report.txt   — human-readable per-competitor summary
    financial_fetch_data.json    — full extracted facts (feed into push script)

After reviewing, run:
    python push_financial_to_supabase.py
"""
from __future__ import annotations

import json
import sys
import time
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# ── Path setup so we can import backend modules ───────────────────────────────
BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

# ── Optional: load .env ───────────────────────────────────────────────────────
try:
    from dotenv import load_dotenv
    _env = BASE_DIR / ".env"
    if _env.exists():
        load_dotenv(_env)
        print(f"[INFO] Loaded .env from {_env}")
except ImportError:
    pass

# ── Supabase ──────────────────────────────────────────────────────────────────
from supabase_client import get_supabase, is_supabase_configured

# ── Extractors ────────────────────────────────────────────────────────────────
from engines.financial.extractors.revenue import (
    extract_revenues_from_text,
    deduplicate_revenue_extractions,
)
from engines.financial.extractors.profitability import (
    extract_profitability_from_text,
    deduplicate_profitability_extractions,
)
from engines.financial.extractors.segments import (
    extract_segments_from_text,
)
from engines.financial.extractors.balance_sheet import (
    extract_balance_sheet_from_text,
)

# ── HTTP fetcher ──────────────────────────────────────────────────────────────
try:
    import requests
    from bs4 import BeautifulSoup
    _HTTP_AVAILABLE = True
except ImportError:
    _HTTP_AVAILABLE = False
    print("[WARN] requests / beautifulsoup4 not installed — will skip live fetching")
    print("       Install with: pip install requests beautifulsoup4")


# =============================================================================
# HELPERS
# =============================================================================

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
}


def fetch_text(url: str, timeout: int = 20) -> str:
    """Fetch a URL and return its visible text content."""
    if not _HTTP_AVAILABLE:
        return ""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        # Remove scripts, styles, nav noise
        for tag in soup(["script", "style", "nav", "footer", "header"]):
            tag.decompose()
        return soup.get_text(separator="\n", strip=True)
    except Exception as exc:
        print(f"  [FETCH ERROR] {url}: {exc}")
        return ""


def get_financial_urls(competitor: dict[str, Any]) -> list[str]:
    """
    Extract IR / financial URLs from a competitor row.
    Checks: scraping_urls.financial, scraping_urls.ir_urls, domain-based fallback.
    """
    urls: list[str] = []
    scraping = competitor.get("scraping_urls") or {}

    # Explicit financial config block
    fin = scraping.get("financial") or {}
    for key in ("ir_urls", "annual_report_urls", "quarterly_urls", "filing_urls"):
        for u in fin.get(key, []):
            if u:
                urls.append(u)

    # Top-level ir_urls fallback
    for u in scraping.get("ir_urls", []):
        if u:
            urls.append(u)

    # Domain-based fallback if no explicit URLs
    if not urls:
        domain = competitor.get("domain") or scraping.get("domain") or ""
        if domain:
            domain = domain.rstrip("/")
            # Common IR page patterns
            for path in ["/investors", "/investor-relations", "/en/investors",
                         "/en-us/investors", "/en/investor-relations",
                         "/finance", "/financials"]:
                urls.append(f"{domain}{path}")

    return list(dict.fromkeys(urls))  # deduplicate, preserve order


def extraction_to_dict(obj: Any) -> dict:
    """Safely convert an extraction dataclass to dict."""
    try:
        return asdict(obj)
    except Exception:
        return obj.__dict__


# =============================================================================
# CORE: run financial extraction for one competitor
# =============================================================================

def run_financial_for_competitor(
    competitor: dict[str, Any],
) -> dict[str, Any]:
    name = competitor.get("name", "Unknown")
    cid  = competitor.get("id", "")
    print(f"\n{'='*60}")
    print(f"  Competitor: {name}  (id={cid[:8]}...)")
    print(f"{'='*60}")

    urls = get_financial_urls(competitor)
    if not urls:
        print("  [SKIP] No financial / IR URLs found for this competitor.")
        return {
            "competitor_id": cid,
            "competitor_name": name,
            "status": "skipped",
            "reason": "no_urls",
            "urls_tried": [],
            "extractions": {},
        }

    print(f"  URLs to fetch ({len(urls)}): {urls}")

    all_revenue       = []
    all_profitability = []
    all_segments      = []
    all_balance       = []
    urls_fetched      = []

    for url in urls:
        print(f"  -> Fetching: {url}")
        text = fetch_text(url)
        if not text:
            print("    [empty / failed]")
            continue
        urls_fetched.append(url)
        print(f"    Got {len(text):,} chars of text")

        # Revenue
        rev = extract_revenues_from_text(text, source_id=url)
        rev = deduplicate_revenue_extractions(rev)
        all_revenue.extend(rev)
        print(f"    Revenue extractions: {len(rev)}")

        # Profitability
        try:
            prof = extract_profitability_from_text(text, source_id=url)
            prof = deduplicate_profitability_extractions(prof)
            all_profitability.extend(prof)
            print(f"    Profitability extractions: {len(prof)}")
        except Exception as e:
            print(f"    [profitability error] {e}")

        # Segments
        try:
            segs = extract_segments_from_text(text, source_id=url)
            all_segments.extend(segs)
            print(f"    Segment extractions: {len(segs)}")
        except Exception as e:
            print(f"    [segments error] {e}")

        # Balance sheet
        try:
            bal = extract_balance_sheet_from_text(text, source_id=url)
            all_balance.extend(bal)
            print(f"    Balance sheet extractions: {len(bal)}")
        except Exception as e:
            print(f"    [balance_sheet error] {e}")

        # Be polite
        time.sleep(1.5)

    total = len(all_revenue) + len(all_profitability) + len(all_segments) + len(all_balance)
    print(f"\n  TOTAL facts extracted: {total}")

    return {
        "competitor_id": cid,
        "competitor_name": name,
        "status": "ok" if total > 0 else "no_data",
        "urls_tried": urls,
        "urls_fetched": urls_fetched,
        "extractions": {
            "revenue":       [extraction_to_dict(e) for e in all_revenue],
            "profitability": [extraction_to_dict(e) for e in all_profitability],
            "segments":      [extraction_to_dict(e) for e in all_segments],
            "balance_sheet": [extraction_to_dict(e) for e in all_balance],
        },
        "counts": {
            "revenue":       len(all_revenue),
            "profitability": len(all_profitability),
            "segments":      len(all_segments),
            "balance_sheet": len(all_balance),
            "total":         total,
        },
    }


# =============================================================================
# REPORT WRITER
# =============================================================================

def write_report(results: list[dict], path: Path) -> None:
    lines = [
        "=" * 70,
        "  RivalMap -- Financial Fetch Report",
        f"  Generated: {datetime.now(timezone.utc).isoformat()}",
        "=" * 70,
        "",
    ]

    for r in results:
        lines.append(f"Competitor: {r['competitor_name']}  [{r['competitor_id'][:8]}...]")
        lines.append(f"  Status : {r['status']}")
        lines.append(f"  URLs tried  : {', '.join(r.get('urls_tried', [])) or 'none'}")
        lines.append(f"  URLs fetched: {', '.join(r.get('urls_fetched', [])) or 'none'}")

        counts = r.get("counts", {})
        if counts:
            lines.append(f"  Facts found:")
            lines.append(f"    Revenue       : {counts.get('revenue', 0)}")
            lines.append(f"    Profitability : {counts.get('profitability', 0)}")
            lines.append(f"    Segments      : {counts.get('segments', 0)}")
            lines.append(f"    Balance Sheet : {counts.get('balance_sheet', 0)}")
            lines.append(f"    ---------------------------------")
            lines.append(f"    TOTAL         : {counts.get('total', 0)}")

        # Show sample revenue extractions
        extractions = r.get("extractions", {})
        rev_list = extractions.get("revenue", [])
        if rev_list:
            lines.append(f"  Revenue samples (up to 5):")
            for e in rev_list[:5]:
                lines.append(
                    f"    {e.get('metric','?')} | "
                    f"{e.get('value','?')} {e.get('currency','?')} | "
                    f"FY{e.get('fiscal_year','?')} {e.get('fiscal_period','?')} | "
                    f"confidence={e.get('confidence_score','?')}"
                )

        prof_list = extractions.get("profitability", [])
        if prof_list:
            lines.append(f"  Profitability samples (up to 5):")
            for e in prof_list[:5]:
                lines.append(
                    f"    {e.get('metric','?')} | "
                    f"{e.get('value','?')} {e.get('currency','?')} | "
                    f"FY{e.get('fiscal_year','?')} {e.get('fiscal_period','?')}"
                )

        seg_list = extractions.get("segments", [])
        if seg_list:
            lines.append(f"  Segment samples (up to 5):")
            for e in seg_list[:5]:
                lines.append(
                    f"    {e.get('segment_name','?')} | "
                    f"{e.get('metric','?')} | "
                    f"{e.get('value','?')} {e.get('currency','?')}"
                )

        lines.append("")

    lines.append("=" * 70)
    lines.append("  To push approved data to Supabase, run:")
    lines.append("      python push_financial_to_supabase.py")
    lines.append("=" * 70)

    path.write_text("\n".join(lines), encoding="utf-8")
    print(f"\n[REPORT] Written to: {path}")


# =============================================================================
# MAIN
# =============================================================================

def main() -> None:
    if not is_supabase_configured():
        print("[ERROR] Supabase is not configured.")
        print("        Make sure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in backend/.env")
        sys.exit(1)

    supabase = get_supabase()

    # ── Fetch all competitors ─────────────────────────────────────────────────
    print("[INFO] Fetching all competitors from Supabase...")
    try:
        resp = supabase.table("competitors").select(
            "id, name, domain, scraping_urls, organization_id, slug"
        ).execute()
    except Exception as exc:
        print(f"[ERROR] Failed to fetch competitors: {exc}")
        sys.exit(1)

    competitors = resp.data or []
    print(f"[INFO] Found {len(competitors)} competitor(s)")

    if not competitors:
        print("[WARN] No competitors found in database. Nothing to do.")
        sys.exit(0)

    # ── Run engine for each competitor ────────────────────────────────────────
    results: list[dict] = []
    for comp in competitors:
        result = run_financial_for_competitor(comp)
        results.append(result)

    # ── Save JSON data ────────────────────────────────────────────────────────
    data_path = BASE_DIR / "financial_fetch_data.json"
    data_path.write_text(
        json.dumps(results, indent=2, ensure_ascii=False, default=str),
        encoding="utf-8",
    )
    print(f"\n[INFO] Full data saved to: {data_path}")

    # ── Write report ──────────────────────────────────────────────────────────
    report_path = BASE_DIR / "financial_fetch_report.txt"
    write_report(results, report_path)

    # ── Console summary ───────────────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("  SUMMARY")
    print("=" * 60)
    for r in results:
        total = r.get("counts", {}).get("total", 0)
        status = r["status"]
        print(f"  {r['competitor_name']:<30} status={status:<10} facts={total}")
    print("=" * 60)
    print(f"\n  Report : {report_path}")
    print(f"  Data   : {data_path}")
    print("\n  Review the report, then run:")
    print("      python push_financial_to_supabase.py")


if __name__ == "__main__":
    main()
