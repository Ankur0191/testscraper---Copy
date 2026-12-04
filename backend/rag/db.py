"""Direct PostgreSQL access for the private ai schema.

The ai schema is intentionally not exposed through Supabase's Data API.
This module is server-only and requires SUPABASE_DB_URL.
"""
from __future__ import annotations

import os
from contextlib import contextmanager
from typing import Iterator

try:
    import psycopg
    from psycopg.rows import dict_row
    from psycopg.types.json import Jsonb
except ImportError:  # pragma: no cover - exercised by configuration tests
    psycopg = None
    dict_row = None
    Jsonb = None


class RagConfigurationError(RuntimeError):
    pass


def get_database_url() -> str:
    value = os.getenv("SUPABASE_DB_URL", "").strip()
    if not value:
        raise RagConfigurationError(
            "SUPABASE_DB_URL is required for the private RAG schema. "
            "Use the Supabase PostgreSQL connection string; never expose it to the browser."
        )
    if not value.startswith(("postgres://", "postgresql://")):
        raise RagConfigurationError("SUPABASE_DB_URL must be a PostgreSQL connection URL.")
    return value


@contextmanager
def connect() -> Iterator["psycopg.Connection"]:
    if psycopg is None:
        raise RagConfigurationError("psycopg is not installed. Install backend requirements.")
    connection = psycopg.connect(
        get_database_url(),
        connect_timeout=int(os.getenv("RAG_DB_CONNECT_TIMEOUT", "10")),
        row_factory=dict_row,
        autocommit=True,
    )
    try:
        # The Phase 1 ai schema is granted to service_role only. The backend
        # connects with a server-side database credential, then narrows the
        # session role before touching private RAG tables.
        connection.execute("SET ROLE service_role")
        yield connection
    finally:
        connection.close()


def jsonb(value):
    if Jsonb is None:
        raise RagConfigurationError("psycopg JSON adapters are unavailable.")
    return Jsonb(value)


def vector_literal(values: list[float]) -> str:
    if len(values) != 1536:
        raise ValueError(f"Expected a 1536-dimensional embedding, received {len(values)}.")
    return "[" + ",".join(format(float(value), ".9g") for value in values) + "]"
