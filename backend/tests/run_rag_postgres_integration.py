"""Run the disposable PostgreSQL/pgvector RAG integration fixtures.

This avoids installing the PostgreSQL client package on the hosted runner.
The script only targets the DATABASE_URL supplied by the CI service container.
"""
from __future__ import annotations

import os
from pathlib import Path

import psycopg
from psycopg.conninfo import conninfo_to_dict, make_conninfo

ROOT = Path(__file__).resolve().parents[1]


def run_sql_file(connection: psycopg.Connection, relative_path: str) -> None:
    path = ROOT / relative_path
    sql = path.read_text(encoding="utf-8")
    # prepare=False selects PostgreSQL's simple-query protocol, which accepts
    # the multi-statement fixture/migration files as authored.
    connection.execute(sql, prepare=False)
    # The connection is in autocommit mode; each fixture is applied directly.
    print(f"PASS: {relative_path}")


def validate_local_dev_database(database_url: str) -> None:
    """Apply the same migration to the minimal local Docker bootstrap."""
    params = conninfo_to_dict(database_url)
    params["dbname"] = "rivalmap_rag_local_dev"
    local_url = make_conninfo(**params)

    with psycopg.connect(database_url, autocommit=True) as admin:
        admin.execute("DROP DATABASE IF EXISTS rivalmap_rag_local_dev WITH (FORCE)")
        admin.execute("CREATE DATABASE rivalmap_rag_local_dev")

    with psycopg.connect(local_url, autocommit=True) as connection:
        run_sql_file(connection, "tests/fixtures/rag_local_dev_bootstrap.sql")
        run_sql_file(connection, "migrations/005_rag_foundation.sql")
        connection.execute("SET ROLE service_role")
        row = connection.execute(
            """
            SELECT
                has_schema_privilege(current_user, 'ai', 'USAGE') AS can_use_ai,
                has_function_privilege(
                    current_user,
                    'public.rag_hybrid_search(uuid,extensions.vector,text,text[],uuid[],integer,real,real)',
                    'EXECUTE'
                ) AS can_retrieve
            """
        ).fetchone()
        if not row["can_use_ai"] or not row["can_retrieve"]:
            raise RuntimeError("The local pilot service_role permissions are incomplete.")
        print("PASS: local Docker bootstrap, migration, and service_role access")


def main() -> None:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("DATABASE_URL must point to the disposable CI PostgreSQL service.")

    with psycopg.connect(database_url, autocommit=True) as connection:
        connection.execute("SET client_min_messages TO warning")
        run_sql_file(connection, "tests/fixtures/rag_supabase_bootstrap.sql")
        run_sql_file(connection, "migrations/005_rag_foundation.sql")
        run_sql_file(connection, "tests/fixtures/rag_runtime_assertions.sql")

    validate_local_dev_database(database_url)
    print("PASS: PostgreSQL 17 + pgvector integration, local bootstrap, and tenant-isolation assertions")


if __name__ == "__main__":
    main()
