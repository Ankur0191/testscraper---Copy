"""Run the disposable PostgreSQL/pgvector RAG integration fixtures.

This avoids installing the PostgreSQL client package on the hosted runner.
The script only targets the DATABASE_URL supplied by the CI service container.
"""
from __future__ import annotations

import os
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[1]


def run_sql_file(connection: psycopg.Connection, relative_path: str) -> None:
    path = ROOT / relative_path
    sql = path.read_text(encoding="utf-8")
    # prepare=False selects PostgreSQL's simple-query protocol, which accepts
    # the multi-statement fixture/migration files as authored.
    connection.execute(sql, prepare=False)
    # The connection is in autocommit mode; each fixture is applied directly.
    print(f"PASS: {relative_path}")


def main() -> None:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("DATABASE_URL must point to the disposable CI PostgreSQL service.")

    with psycopg.connect(database_url, autocommit=True) as connection:
        connection.execute("SET client_min_messages TO warning")
        run_sql_file(connection, "tests/fixtures/rag_supabase_bootstrap.sql")
        run_sql_file(connection, "migrations/005_rag_foundation.sql")
        run_sql_file(connection, "tests/fixtures/rag_runtime_assertions.sql")

    print("PASS: PostgreSQL 17 + pgvector integration and tenant-isolation assertions")


if __name__ == "__main__":
    main()
