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
import logging
import os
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
