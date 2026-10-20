"""
Source State Persistence
==========================
Manages the data_source_state table — the scheduler's source of truth
for crawl scheduling, status tracking, and concurrency control.

The claim_due_job() function uses FOR UPDATE SKIP LOCKED for safe
multi-worker concurrency — see the SQL migration for the DB function.
"""
from __future__ import annotations

from datetime import datetime, timezone, timedelta
from typing import Any


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def update_source_state(
    supabase,
    organization_id: str,
    competitor_id: str,
    source_type: str,
    *,
    status: str,                    # 'idle' | 'running' | 'done' | 'failed'
    worker_id: str | None = None,
    error: str | None = None,
    ttl: timedelta | None = None,
) -> None:
    """
    Upsert a data_source_state row.

    ttl:
        When status='done', sets next_crawl_at = now + ttl.
        When status='failed', sets next_crawl_at for retry backoff.
        When None and status='done', leaves next_crawl_at unchanged.
    """
    now = _now()
    row: dict[str, Any] = {
        "organization_id": organization_id,
        "competitor_id": competitor_id,
        "source_type": source_type,
        "crawl_status": status,
        "error_message": error,
        "worker_id": worker_id,
    }

    if status in ("done", "failed"):
        row["last_crawled_at"] = now
        row["worker_id"] = None
        row["claimed_at"] = None

    if status == "done" and ttl is not None:
        next_run = datetime.now(timezone.utc) + ttl
        row["next_crawl_at"] = next_run.isoformat()

    if status == "running":
        row["claimed_at"] = now

    supabase.table("data_source_state").upsert(
        row,
        on_conflict="competitor_id,source_type",
    ).execute()

    print(
        f"[STATE] {source_type}@{competitor_id[:8]}…"
        f" → {status}"
        + (f" (next: {row.get('next_crawl_at', '—')})" if "next_crawl_at" in row else "")
    )


def claim_due_job(supabase, worker_id: str) -> dict[str, Any] | None:
    """
    Atomically claim one due job using the claim_due_job() DB RPC.
    Returns the claimed row dict or None if no jobs are due.

    The DB function uses FOR UPDATE SKIP LOCKED — safe for multi-worker use.
    """
    result = supabase.rpc("claim_due_job", {
        "p_worker_id": worker_id,
        "p_now": _now(),
    }).execute()

    rows = result.data or []
    return rows[0] if rows else None


def initialize_source_states(
    supabase,
    organization_id: str,
    competitor_id: str,
    source_types: list[str],
) -> None:
    """
    Create initial data_source_state rows for a new competitor.
    Uses ON CONFLICT DO NOTHING — safe to call multiple times.
    """
    rows = [
        {
            "organization_id": organization_id,
            "competitor_id": competitor_id,
            "source_type": src,
            "crawl_status": "idle",
            "next_crawl_at": _now(),
        }
        for src in source_types
    ]
    # Supabase upsert with ignoreDuplicates
    supabase.table("data_source_state").upsert(
        rows,
        on_conflict="competitor_id,source_type",
        ignore_duplicates=True,
    ).execute()
    print(f"[STATE] Initialized {len(rows)} source states for competitor {competitor_id[:8]}…")
