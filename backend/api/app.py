"""
RivalMap — FastAPI Backend
============================
Provides authenticated HTTP endpoints for triggering engine runs.

Authentication: X-Api-Key header verified against BACKEND_API_SECRET env var.
All endpoints are server-to-server only — not called from the browser.

Endpoints:
  GET  /health                           — liveness probe
  GET  /engines                          — list registered engine IDs
  POST /scrape/{competitor_id}           — run all engines for a competitor
  POST /scrape/{competitor_id}/{engine}  — run a single engine

Security rules:
  - organization_id is ALWAYS resolved from the DB via competitor_id.
    It is NEVER accepted from the HTTP request body or query string.
  - Competitor existence is verified before any engine runs.
  - Invalid engine_ids return 400 (not 500) so the caller can handle them.
"""
from __future__ import annotations

import hmac
import json
import logging
import os
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

try:
    from fastapi import FastAPI, Depends, HTTPException, Header, status
    from fastapi.responses import JSONResponse
    from fastapi.middleware.cors import CORSMiddleware
    _FASTAPI_AVAILABLE = True
except ImportError:
    _FASTAPI_AVAILABLE = False

from supabase_client import get_supabase
from rag.api import router as rag_router
from briefings.assistant import Request as DecisionRequest, run as run_decision

# ── Application ────────────────────────────────────────────────────────────────

if not _FASTAPI_AVAILABLE:
    raise ImportError("FastAPI is not installed. Run: pip install fastapi uvicorn[standard]")

app = FastAPI(
    # Vercel's Python runtime supplies its own telemetry logger interface.
    # Disable FastAPI's native OTel ASGI hook to avoid an incompatible
    # opentelemetry._logs.get_logger signature in the serverless runtime.
    telemetry={"tracing": False, "metrics": False, "logs": False},
    title="RivalMap Worker API",
    description="RivalMap intelligence worker and authenticated Executive Copilot API.",
    version="1.0.0",
    docs_url="/docs",        # Swagger UI (dev only — gate behind auth in production)
    redoc_url="/redoc",
)

# Browser access is limited to explicitly configured RivalMap frontend origins.
def _cors_origins() -> list[str]:
    configured = os.getenv(
        "RIVALMAP_FRONTEND_ORIGINS",
        "https://demo.rivalmap.ai,http://localhost:3000,http://127.0.0.1:3000",
    )
    return [origin.strip() for origin in configured.split(",") if origin.strip()]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Api-Key"],
)
app.include_router(rag_router)


# ── Precomputed competitor briefing worker ────────────────────────────────────

@app.get("/briefings/cron")
def generate_competitor_briefings(
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> dict[str, Any]:
    """
    Vercel daily cron entry point. No browser session or workspace ID is accepted.
    The service resolves tracked companies and tenant IDs from Supabase itself.
    """
    expected = os.getenv("CRON_SECRET", "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Briefing scheduler is not configured.",
        )
    if not authorization or not hmac.compare_digest(authorization, f"Bearer {expected}"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized.",
        )

    try:
        from briefings.service import generate_all_briefings
        return generate_all_briefings()
    except Exception as exc:
        logging.getLogger("rivalmap.briefings").exception("Scheduled briefing run failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Competitor briefing generation failed. See backend logs.",
        ) from exc


# ── Authenticated manual briefing preparation ────────────────────────────────

def _user_from_supabase_token(authorization: str | None) -> dict[str, Any]:
    """Verify a browser's Supabase access token without trusting client-supplied user IDs."""
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to prepare a briefing.")
    parts = authorization.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session.")
    supabase_url = (os.getenv("SUPABASE_URL") or "").rstrip("/")
    anon_key = os.getenv("SUPABASE_ANON_KEY") or ""
    if not supabase_url or not anon_key:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Authentication is not configured.")
    request = urllib.request.Request(
        f"{supabase_url}/auth/v1/user",
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {parts[1]}",
            "Accept": "application/json",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            user = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session has expired. Sign in again.") from exc
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Could not verify your session.") from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Could not verify your session.") from exc
    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session.")
    return user


def _membership_can_read_briefing(membership: dict[str, Any]) -> bool:
    if membership.get("role") == "owner":
        return True
    access = membership.get("pillar_access")
    if not isinstance(access, dict):
        return False
    levels = {"none": 0, "read": 1, "contribute": 2, "admin": 3, "full": 3}
    return all(levels.get(str(access.get(pillar) or "none").lower(), 0) >= 1 for pillar in ("news", "linkedin"))


@app.post("/briefings/manual")
def prepare_competitor_briefing_manually(
    payload: dict[str, Any],
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> dict[str, Any]:
    """
    Force-refresh one selected competitor. The caller must be signed in and
    have News + LinkedIn read access to the selected company's workspace.
    Progress is persisted to Supabase as each stage completes.
    """
    user = _user_from_supabase_token(authorization)
    try:
        run_id = str(uuid.UUID(str(payload.get("run_id") or "")))
        competitor_id = str(uuid.UUID(str(payload.get("competitor_id") or "")))
    except (ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A valid run_id and competitor_id are required.") from exc

    supabase = get_supabase()
    competitor_rows = (
        supabase.table("competitors")
        .select("id,organization_id,name,is_tracked")
        .eq("id", competitor_id)
        .limit(1)
        .execute()
        .data or []
    )
    if not competitor_rows or not competitor_rows[0].get("organization_id"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tracked competitor not found.")
    competitor = competitor_rows[0]
    if not competitor.get("is_tracked"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This competitor is not currently tracked.")
    organization_id = str(competitor["organization_id"])

    memberships = (
        supabase.table("organization_members")
        .select("role,pillar_access")
        .eq("organization_id", organization_id)
        .eq("user_id", str(user["id"]))
        .limit(1)
        .execute()
        .data or []
    )
    if not memberships or not _membership_can_read_briefing(memberships[0]):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You need News and LinkedIn read access to prepare this briefing.")

    stale_before = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    active_runs = (
        supabase.table("competitor_briefing_runs")
        .select("id")
        .eq("organization_id", organization_id)
        .eq("competitor_id", competitor_id)
        .in_("status", ["queued", "running"])
        .gte("updated_at", stale_before)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
        .data or []
    )
    if active_runs:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A briefing is already being prepared for this company.")

    now = datetime.now(timezone.utc).isoformat()
    (
        supabase.table("competitor_briefing_runs")
        .insert({
            "id": run_id,
            "organization_id": organization_id,
            "competitor_id": competitor_id,
            "requested_by": str(user["id"]),
            "status": "running",
            "progress": 2,
            "stage": "starting",
            "message": "Starting the briefing preparation.",
            "started_at": now,
            "updated_at": now,
        })
        .execute()
    )

    def save_progress(update: dict[str, Any]) -> None:
        supabase.table("competitor_briefing_runs").update({
            "status": "running",
            "progress": update["progress"],
            "stage": update["stage"],
            "message": update["message"],
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", run_id).execute()

    try:
        from briefings.service import generate_all_briefings
        result = generate_all_briefings(
            competitor_id=competitor_id,
            progress_callback=save_progress,
        )
        completed_at = datetime.now(timezone.utc).isoformat()
        supabase.table("competitor_briefing_runs").update({
            "status": "completed",
            "progress": 100,
            "stage": "completed",
            "message": f"Briefing prepared for {competitor.get('name')}.",
            "error_message": None,
            "updated_at": completed_at,
            "completed_at": completed_at,
        }).eq("id", run_id).execute()
        return {"ok": True, "run_id": run_id, "competitor_id": competitor_id, **result}
    except Exception as exc:
        logging.getLogger("rivalmap.briefings").exception(
            "Manual briefing preparation failed for competitor %s", competitor_id
        )
        failed_at = datetime.now(timezone.utc).isoformat()
        try:
            supabase.table("competitor_briefing_runs").update({
                "status": "failed",
                "stage": "failed",
                "message": "The briefing could not be completed.",
                "error_message": "The preparation run failed. Retry the briefing; technical details are available in backend logs.",
                "updated_at": failed_at,
                "completed_at": failed_at,
            }).eq("id", run_id).execute()
        except Exception:
            logging.getLogger("rivalmap.briefings").exception("Could not persist manual briefing failure")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The briefing could not be completed. Please retry.",
        ) from exc


# ── Authentication ─────────────────────────────────────────────────────────────

def _get_api_secret() -> str:
    secret = os.environ.get("BACKEND_API_SECRET", "")
    if not secret:
        raise RuntimeError("BACKEND_API_SECRET environment variable is not set.")
    return secret


def verify_api_key(x_api_key: str = Header(..., alias="X-Api-Key")) -> None:
    """FastAPI dependency — rejects requests without a valid API key."""
    try:
        expected = _get_api_secret()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server misconfiguration: API secret not set."
        ) from exc

    if x_api_key != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key.",
            headers={"WWW-Authenticate": "ApiKey"},
        )


# ── Helpers ────────────────────────────────────────────────────────────────────

def _fetch_competitor(competitor_id: str) -> dict[str, Any]:
    """
    Resolve a competitor row from Supabase.
    Raises HTTPException 404 if not found.
    organization_id is read from the DB row — NEVER from the request.
    """
    supabase = get_supabase()
    result = (
        supabase.table("competitors")
        .select("*")
        .eq("id", competitor_id)
        .single()
        .execute()
    )
    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Competitor {competitor_id!r} not found.",
        )
    return result.data


# ── Routes ─────────────────────────────────────────────────────────────────────

@app.get("/health")
def health() -> dict[str, str]:
    """Liveness probe — returns immediately without hitting the DB."""
    return {"status": "ok"}


@app.get("/engines", dependencies=[Depends(verify_api_key)])
def list_engines() -> dict[str, list[str]]:
    """List all registered engine IDs."""
    from dispatcher import registry

    return {"engines": registry.all_ids()}


@app.post("/scrape/{competitor_id}", dependencies=[Depends(verify_api_key)])
def scrape_all(competitor_id: str) -> dict[str, Any]:
    """
    Run all registered engines for the given competitor.

    organization_id is resolved from the DB — never from the request.
    """
    from dispatcher import build_competitor_config, registry, run_engine

    competitor = _fetch_competitor(competitor_id)
    org_id     = competitor["organization_id"]
    config     = build_competitor_config(competitor)
    supabase   = get_supabase()

    results = {}
    for engine_id in registry.all_ids():
        results[engine_id] = run_engine(
            engine_id=engine_id,
            competitor_config=config,
            organization_id=org_id,
            competitor_id=competitor_id,
            supabase=supabase,
        )

    total = sum(r.get("total", 0) for r in results.values())
    return {
        "competitor_id": competitor_id,
        "organization_id": org_id,
        "engines_run": list(results),
        "total_records": total,
        "results": results,
    }


@app.post("/scrape/{competitor_id}/{engine_id}", dependencies=[Depends(verify_api_key)])
def scrape_engine(competitor_id: str, engine_id: str) -> dict[str, Any]:
    """
    Run a single engine for the given competitor.

    Returns 400 if the engine_id is not registered.
    organization_id is resolved from the DB — never from the request.
    """
    from dispatcher import registry, build_competitor_config, run_engine

    # Validate engine_id before hitting the DB
    if engine_id not in registry.all_ids():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown engine: {engine_id!r}. Available: {registry.all_ids()}",
        )

    competitor = _fetch_competitor(competitor_id)
    org_id     = competitor["organization_id"]
    config     = build_competitor_config(competitor)
    supabase   = get_supabase()

    result = run_engine(
        engine_id=engine_id,
        competitor_config=config,
        organization_id=org_id,
        competitor_id=competitor_id,
        supabase=supabase,
    )

    return {
        "competitor_id": competitor_id,
        "organization_id": org_id,
        **result,
    }




@app.post("/briefings/assist")
def prepare_decision(payload: DecisionRequest, authorization: str | None = Header(default=None)):
    user = _user_from_supabase_token(authorization)
    return run_decision(payload, str(user["id"]), get_supabase())


@app.post("/briefings/refresh-alerts")
def refresh_alerts(organization_id: uuid.UUID, timestamp: int, authorization: str | None = Header(default=None)):
    """Only the signed workspace worker can request a bounded backlog batch."""
    import time
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    # Pinned public key only. Only the TIC refresh service needs the signing credential.
    public = Ed25519PublicKey.from_public_bytes(bytes.fromhex(
        "12038eb62091860f751919fc4967d9f8f22bf71a582afae465f335ad9a855099"
    ))
    message = f"rm-alerts-v1:{organization_id}:{timestamp}".encode()
    try:
        if abs(time.time() - timestamp) > 180 or not (authorization or "").startswith("Bearer "):
            raise ValueError()
        public.verify(bytes.fromhex(authorization[7:]), message)
    except (InvalidSignature, ValueError):
        raise HTTPException(403, "Invalid worker signature.") from None
    from briefings.alert_labels import classify
    return {"classified": len(classify(get_supabase(), organization_id))}
