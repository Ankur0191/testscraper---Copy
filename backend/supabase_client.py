"""
RivalMap — Supabase Client
============================
Singleton service-role Supabase client for backend/worker use.

SECURITY RULES:
  - Uses SUPABASE_SERVICE_ROLE_KEY — bypasses all RLS.
  - This module MUST only be imported by server-side Python code.
  - NEVER expose this client or its credentials to the frontend.
  - Every write MUST explicitly include organization_id.
  - Log failures, never log credential values.

Usage:
    from supabase_client import get_supabase
    supabase = get_supabase()
    supabase.table("competitors").select("*").execute()
"""
from __future__ import annotations

import os
from pathlib import Path

# Load .env in development (no-op in production if already set)
try:
    from dotenv import load_dotenv
    _env = Path(__file__).resolve().parent / ".env"
    if _env.exists():
        load_dotenv(_env)
except ImportError:
    pass  # python-dotenv not installed — rely on environment variables

try:
    from supabase import create_client, Client as SupabaseClient
    _SUPABASE_AVAILABLE = True
except ImportError:
    _SUPABASE_AVAILABLE = False
    SupabaseClient = None  # type: ignore[assignment,misc]

_client: "SupabaseClient | None" = None


def get_supabase() -> "SupabaseClient":
    """
    Return the singleton service-role Supabase client.
    Raises RuntimeError if Supabase credentials are not configured.
    """
    global _client

    if not _SUPABASE_AVAILABLE:
        raise RuntimeError(
            "supabase-py is not installed. "
            "Run: pip install supabase>=2.0,<3"
        )

    if _client is None:
        url = os.environ.get("SUPABASE_URL", "")
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

        if not url or not key:
            raise RuntimeError(
                "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. "
                "Copy backend/.env.example to backend/.env and fill in values."
            )

        _client = create_client(url, key)

    return _client


def is_supabase_configured() -> bool:
    """
    Returns True if Supabase credentials are available.
    Used by main.py to decide whether to persist results.
    Does not create the client — safe to call without credentials.
    """
    return bool(
        _SUPABASE_AVAILABLE
        and os.environ.get("SUPABASE_URL")
        and os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    )
