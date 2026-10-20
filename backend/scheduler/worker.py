"""
RivalMap — Continuous Crawler Worker
=======================================
Polls data_source_state for due jobs, claims them atomically using
FOR UPDATE SKIP LOCKED (via the claim_due_job() DB RPC), runs the
appropriate engine via the dispatcher, then updates source state.

Concurrency model:
  - Multiple worker processes can run simultaneously.
  - FOR UPDATE SKIP LOCKED guarantees each worker claims a different job.
  - worker_id (UUID per process) identifies which worker holds a job.

Usage:
  python -m scheduler.worker               # run indefinitely
  python -m scheduler.worker --once        # run one job then exit (for testing)
  python -m scheduler.worker --engine governance  # process only one engine type
"""
from __future__ import annotations

import argparse
import time
import uuid
from datetime import datetime, timezone
from typing import Any

from dispatcher import build_competitor_config, registry, run_engine
from persistence.source_state import claim_due_job, update_source_state
from supabase_client import get_supabase

WORKER_ID = str(uuid.uuid4())
POLL_INTERVAL_SECONDS = 30


def _resolve_competitor(supabase, job: dict[str, Any]) -> dict[str, Any] | None:
    """Fetch the full competitor row from DB to build the engine config."""
    competitor_id = job["competitor_id"]
    result = (
        supabase.table("competitors")
        .select("*")
        .eq("id", competitor_id)
        .single()
        .execute()
    )
    if not result.data:
        print(f"[WORKER] Competitor {competitor_id} not found in DB — skipping job")
        return None
    return result.data


def process_job(supabase, job: dict[str, Any]) -> None:
    """Process one claimed job end-to-end."""
    engine_id     = job["source_type"]
    competitor_id = job["competitor_id"]
    org_id        = job["organization_id"]

    print(
        f"\n[WORKER] Processing job: engine={engine_id}"
        f" competitor={competitor_id[:8]}…"
        f" worker={WORKER_ID[:8]}…"
    )

    # Verify engine is registered (handles unknown source types gracefully)
    try:
        registry.get(engine_id)
    except ValueError:
        print(f"[WORKER] Unknown engine_id={engine_id!r} — marking failed")
        update_source_state(
            supabase, org_id, competitor_id, engine_id,
            status="failed",
            error=f"No engine registered for source_type={engine_id!r}",
        )
        return

    competitor_row = _resolve_competitor(supabase, job)
    if not competitor_row:
        update_source_state(
            supabase, org_id, competitor_id, engine_id,
            status="failed",
            error="Competitor row not found in DB",
        )
        return

    competitor_config = build_competitor_config(competitor_row)

    result = run_engine(
        engine_id=engine_id,
        competitor_config=competitor_config,
        organization_id=org_id,
        competitor_id=competitor_id,
        supabase=supabase,
    )

    status = "done" if result["ok"] else "failed"
    print(
        f"[WORKER] Job complete: engine={engine_id}"
        f" status={status} total_scraped={result['total']}"
        f" counts={result['counts']}"
    )


def run_worker(
    *,
    once: bool = False,
    engine_filter: str | None = None,
) -> None:
    """
    Main worker loop.

    once:           Exit after processing one job (useful for tests).
    engine_filter:  Only claim jobs for this engine_id (None = all).
    """
    supabase = get_supabase()
    print(f"[WORKER] Started. worker_id={WORKER_ID}")
    print(f"[WORKER] Poll interval: {POLL_INTERVAL_SECONDS}s")
    if engine_filter:
        print(f"[WORKER] Engine filter: {engine_filter}")

    while True:
        job = claim_due_job(supabase, WORKER_ID)

        if job and (engine_filter is None or job["source_type"] == engine_filter):
            process_job(supabase, job)
            if once:
                print("[WORKER] --once flag set, exiting after one job.")
                return
        elif job:
            # Job exists but doesn't match engine_filter — release it
            print(f"[WORKER] Skipping job for engine {job['source_type']} (filter={engine_filter})")
            # Re-release by resetting to idle so another worker can pick it up
            update_source_state(
                supabase,
                job["organization_id"],
                job["competitor_id"],
                job["source_type"],
                status="idle",
            )
        else:
            now = datetime.now(timezone.utc).strftime("%H:%M:%S")
            print(f"[WORKER] [{now}] No due jobs. Sleeping {POLL_INTERVAL_SECONDS}s…")
            if once:
                print("[WORKER] --once flag set, no jobs found, exiting.")
                return
            time.sleep(POLL_INTERVAL_SECONDS)


def main() -> None:
    parser = argparse.ArgumentParser(description="RivalMap crawler worker")
    parser.add_argument(
        "--once",
        action="store_true",
        help="Process one job then exit (for testing/CI)"
    )
    parser.add_argument(
        "--engine",
        default=None,
        help="Only process jobs for this engine_id (e.g. governance, news)"
    )
    args = parser.parse_args()
    run_worker(once=args.once, engine_filter=args.engine)


if __name__ == "__main__":
    main()
