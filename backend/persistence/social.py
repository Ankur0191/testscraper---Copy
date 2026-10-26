"""Supabase persistence for X-first social intelligence."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def upsert_social_posts(supabase, rows: list[dict[str, Any]]) -> int:
    """Idempotently store normalized posts. Never deletes prior observations."""
    if not rows:
        return 0
    accepted = 0
    # Keep batches modest to avoid oversized PostgREST requests.
    for offset in range(0, len(rows), 100):
        batch = rows[offset:offset + 100]
        result = supabase.table("social_posts").upsert(
            batch,
            on_conflict="organization_id,competitor_id,platform,external_id",
        ).execute()
        accepted += len(result.data or batch)
    return accepted


def update_profile_result(
    supabase,
    profile_id: str,
    *,
    status: str,
    x_user_id: str | None = None,
    metadata: dict[str, Any] | None = None,
    enabled: bool | None = None,
) -> None:
    allowed = {
        "official_link_verified", "profile_exists", "candidate",
        "not_found", "regional_only", "access_limited", "not_confirmed",
    }
    if status not in allowed:
        raise ValueError(f"Unsupported social profile status: {status}")
    row: dict[str, Any] = {
        "verification_status": status,
        "last_verified_at": utc_now(),
        "updated_at": utc_now(),
    }
    if x_user_id is not None:
        row["x_user_id"] = str(x_user_id)
    if metadata is not None:
        row["profile_metadata"] = metadata
    if enabled is not None:
        row["is_enabled"] = enabled
    supabase.table("social_profiles").update(row).eq("id", profile_id).execute()


def start_collection_run(
    supabase,
    *,
    organization_id: str,
    competitor_id: str | None,
    mode: str,
    requested_limit: int,
    estimated_cost_usd: float,
    query_text: str | None = None,
    config: dict[str, Any] | None = None,
) -> str:
    row = {
        "organization_id": organization_id,
        "competitor_id": competitor_id,
        "platform": "x",
        "mode": mode,
        "status": "running",
        "requested_limit": max(0, int(requested_limit)),
        "estimated_cost_usd": max(0.0, float(estimated_cost_usd)),
        "query_text": query_text,
        "config": config or {},
    }
    result = supabase.table("social_collection_runs").insert(row).execute()
    data = result.data or []
    if not data or not data[0].get("id"):
        raise RuntimeError("Supabase did not return a social collection run id.")
    return str(data[0]["id"])


def finish_collection_run(
    supabase,
    run_id: str,
    *,
    status: str,
    posts_fetched: int = 0,
    posts_upserted: int = 0,
    profiles_checked: int = 0,
    actual_cost_usd: float | None = None,
    error_message: str | None = None,
) -> None:
    if status not in {"succeeded", "partial", "failed", "dry_run"}:
        raise ValueError(f"Invalid final run status: {status}")
    row: dict[str, Any] = {
        "status": status,
        "posts_fetched": max(0, int(posts_fetched)),
        "posts_upserted": max(0, int(posts_upserted)),
        "profiles_checked": max(0, int(profiles_checked)),
        "error_message": error_message[:2000] if error_message else None,
        "completed_at": utc_now(),
    }
    if actual_cost_usd is not None:
        row["actual_cost_usd"] = max(0.0, float(actual_cost_usd))
    supabase.table("social_collection_runs").update(row).eq("id", run_id).execute()
