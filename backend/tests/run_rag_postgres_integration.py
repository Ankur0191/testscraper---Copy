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
        run_sql_file(connection, "migrations/006_rag_storage_profile_exact_scan.sql")
        index_state = connection.execute(
            "SELECT to_regclass('ai.rag_chunks_embedding_hnsw_idx') IS NULL"
        ).fetchone()[0]
        if not index_state:
            raise RuntimeError("The local storage-profile migration did not remove the HNSW index.")
        connection.execute("SET ROLE service_role")
        row = connection.execute(
            """
            SELECT
                has_schema_privilege(current_user, 'ai', 'USAGE') AS can_use_ai,
                has_function_privilege(
                    current_user,
                    'public.rag_hybrid_search(uuid,extensions.vector,text,text[],uuid[],integer,real,real)',
                    'EXECUTE'
                ) AS can_retrieve,
                has_table_privilege(current_user, 'auth.users', 'INSERT') AS can_insert_auth_user,
                has_column_privilege(current_user, 'auth.users', 'id', 'SELECT') AS can_read_auth_conflict_key
            """
        ).fetchone()
        if not all(row):
            raise RuntimeError("The local pilot service_role permissions are incomplete.")

        # Exercise the same minimal reference-row writes used by the local
        # workspace sync script. No production source rows are copied here.
        connection.execute(
            """
            INSERT INTO public.organizations (id, name, slug)
            VALUES ('30000000-0000-0000-0000-000000000001', 'Local Pilot', 'local-pilot')
            ON CONFLICT (id) DO NOTHING
            """
        )
        connection.execute(
            """
            INSERT INTO public.competitors (id, organization_id, name)
            VALUES (
              '40000000-0000-0000-0000-000000000001',
              '30000000-0000-0000-0000-000000000001',
              'Local Competitor'
            ) ON CONFLICT (organization_id, id) DO NOTHING
            """
        )
        user_id = "50000000-0000-0000-0000-000000000001"
        connection.execute(
            "INSERT INTO auth.users (id) VALUES (%s) ON CONFLICT (id) DO NOTHING",
            (user_id,),
        )
        # Repeat the exact conflict-key path used by sync_rag_workspace.py.
        connection.execute(
            "INSERT INTO auth.users (id) VALUES (%s) ON CONFLICT (id) DO NOTHING",
            (user_id,),
        )
        connection.execute(
            """
            INSERT INTO public.organization_members (organization_id, user_id, role)
            VALUES (
              '30000000-0000-0000-0000-000000000001',
              '50000000-0000-0000-0000-000000000001',
              'owner'
            ) ON CONFLICT (organization_id, user_id) DO NOTHING
            """
        )
        print("PASS: local Docker bootstrap, migration, service_role access, and reference seeding")


def main() -> None:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("DATABASE_URL must point to the disposable CI PostgreSQL service.")

    with psycopg.connect(database_url, autocommit=True) as connection:
        connection.execute("SET client_min_messages TO warning")
        run_sql_file(connection, "tests/fixtures/rag_supabase_bootstrap.sql")
        run_sql_file(connection, "migrations/005_rag_foundation.sql")
        run_sql_file(connection, "migrations/006_rag_storage_profile_exact_scan.sql")
        index_state = connection.execute(
            "SELECT to_regclass('ai.rag_chunks_embedding_hnsw_idx') IS NULL"
        ).fetchone()[0]
        if not index_state:
            raise RuntimeError("The storage-profile migration did not remove the HNSW index.")
        run_sql_file(connection, "tests/fixtures/rag_runtime_assertions.sql")

    validate_local_dev_database(database_url)
    print("PASS: PostgreSQL 17 + pgvector integration, local bootstrap, and tenant-isolation assertions")


if __name__ == "__main__":
    main()
