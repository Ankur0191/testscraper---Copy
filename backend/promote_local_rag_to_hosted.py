"""Promote an already-embedded local RAG corpus to hosted TICRivalmap.

The transfer copies all documents, pillar links, chunk text and stored vectors.
It intentionally does not copy completed embedding-job history: the hosted chat
runtime does not read those historical worker rows. It also expects the hosted
storage-profile migration to remove the HNSW index; exact vector scans remain
available and preserve all embeddings.

No OpenAI calls are made and canonical public intelligence tables are read-only.

Environment:
  SUPABASE_DB_URL   Local source DB (the current Docker pilot database).
  RAG_TARGET_DB_URL Hosted TICRivalmap PostgreSQL session-pooler URL.

First run without --apply to inspect counts and projected database size.
The hosted 005 and 006 migrations must be applied before --apply.
"""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
from typing import Any, Callable

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ORG_ID_DEFAULT = "00000000-0000-0000-0000-000000000001"
BATCH_SIZE = 250
FREE_PLAN_HEADROOM_BYTES = 450 * 1024 * 1024
STORAGE_ESTIMATE_HEADROOM = 1.15

DOCUMENT_COLUMNS = (
    "id", "organization_id", "competitor_id", "source_schema", "source_table",
    "source_record_id", "document_type", "title", "content", "source_name",
    "source_type", "canonical_url", "source_published_at", "source_date_status",
    "source_reliability", "confidence", "importance", "content_hash", "metadata",
    "is_active", "indexed_at", "created_at", "updated_at",
)
PILLAR_COLUMNS = (
    "organization_id", "document_id", "pillar_slug", "assigned_by",
    "confidence", "created_at",
)
CHUNK_COLUMNS = (
    "id", "organization_id", "document_id", "chunk_index", "content",
    "content_hash", "embedding", "embedding_model", "embedding_created_at",
    "metadata", "created_at", "updated_at",
)


def _connect_source(url: str) -> psycopg.Connection:
    connection = psycopg.connect(url, row_factory=dict_row)
    connection.execute("SET ROLE service_role")
    return connection


def _connect_target(url: str) -> psycopg.Connection:
    connection = psycopg.connect(url, row_factory=dict_row, autocommit=True)
    # Session mode is required because the runtime uses session-level SET ROLE.
    connection.execute("SET ROLE service_role")
    return connection


def _relation_size(connection: psycopg.Connection, relation: str) -> int:
    row = connection.execute(
        "SELECT pg_total_relation_size(%s::regclass) AS bytes",
        (relation,),
    ).fetchone()
    return int(row["bytes"])


def _source_stats(connection: psycopg.Connection, organization_id: str) -> dict[str, Any]:
    docs = connection.execute(
        "SELECT count(*) AS n FROM ai.rag_documents WHERE organization_id = %s",
        (organization_id,),
    ).fetchone()["n"]
    pillars = connection.execute(
        "SELECT count(*) AS n FROM ai.document_pillars WHERE organization_id = %s",
        (organization_id,),
    ).fetchone()["n"]
    chunks = connection.execute(
        """
        SELECT count(*) AS total,
               count(*) FILTER (WHERE embedding IS NOT NULL) AS embedded,
               count(*) FILTER (WHERE embedding IS NULL) AS missing
        FROM ai.rag_chunks
        WHERE organization_id = %s
        """,
        (organization_id,),
    ).fetchone()
    jobs = connection.execute(
        """
        SELECT status, count(*) AS n
        FROM ai.embedding_jobs
        WHERE organization_id = %s
        GROUP BY status
        ORDER BY status
        """
    , (organization_id,)).fetchall()

    table_sizes = {
        table: _relation_size(connection, f"ai.{table}")
        for table in ("rag_documents", "document_pillars", "rag_chunks")
    }
    embedding_jobs_bytes = _relation_size(connection, "ai.embedding_jobs")
    hnsw_index_bytes = int(connection.execute(
        """
        SELECT COALESCE(pg_relation_size(
            to_regclass('ai.rag_chunks_embedding_hnsw_idx')
        ), 0) AS bytes
        """
    ).fetchone()["bytes"])
    database_bytes = int(connection.execute(
        "SELECT pg_database_size(current_database()) AS bytes"
    ).fetchone()["bytes"])

    copy_payload_bytes = sum(table_sizes.values()) - hnsw_index_bytes
    if copy_payload_bytes < 0:
        raise RuntimeError("The HNSW index size exceeds the measured RAG table sizes.")

    return {
        "documents": int(docs),
        "pillar_links": int(pillars),
        "chunks": int(chunks["total"]),
        "embedded_chunks": int(chunks["embedded"]),
        "missing_embeddings": int(chunks["missing"]),
        "embedding_jobs": {row["status"]: int(row["n"]) for row in jobs},
        "embedding_jobs_total": sum(int(row["n"]) for row in jobs),
        "table_sizes_bytes": table_sizes,
        "embedding_jobs_history_bytes_not_copied": embedding_jobs_bytes,
        "hnsw_index_bytes_not_copied": hnsw_index_bytes,
        "raw_rag_storage_bytes": sum(table_sizes.values()) + embedding_jobs_bytes,
        "copy_payload_bytes_without_hnsw_or_job_history": copy_payload_bytes,
        "database_size_bytes": database_bytes,
    }


def _target_stats(
    connection: psycopg.Connection,
    organization_id: str,
) -> dict[str, Any]:
    schema_ready = connection.execute(
        """
        SELECT to_regclass('ai.rag_documents') IS NOT NULL AS documents_ready,
               to_regclass('ai.document_pillars') IS NOT NULL AS pillars_ready,
               to_regclass('ai.rag_chunks') IS NOT NULL AS chunks_ready,
               to_regclass('ai.embedding_jobs') IS NOT NULL AS jobs_ready
        """
    ).fetchone()
    ready = all(bool(value) for value in schema_ready.values())
    size = int(connection.execute(
        "SELECT pg_database_size(current_database()) AS bytes"
    ).fetchone()["bytes"])
    hnsw_exists = connection.execute(
        "SELECT to_regclass('ai.rag_chunks_embedding_hnsw_idx') IS NOT NULL AS exists"
    ).fetchone()["exists"]

    if not ready:
        return {
            "schema_ready": False,
            "hnsw_index_exists": bool(hnsw_exists),
            "database_size_bytes": size,
            "existing_rows": None,
        }

    counts = {
        "documents": int(connection.execute(
            "SELECT count(*) AS n FROM ai.rag_documents WHERE organization_id = %s",
            (organization_id,),
        ).fetchone()["n"]),
        "pillar_links": int(connection.execute(
            "SELECT count(*) AS n FROM ai.document_pillars WHERE organization_id = %s",
            (organization_id,),
        ).fetchone()["n"]),
        "chunks": int(connection.execute(
            "SELECT count(*) AS n FROM ai.rag_chunks WHERE organization_id = %s",
            (organization_id,),
        ).fetchone()["n"]),
        "embedding_jobs": int(connection.execute(
            "SELECT count(*) AS n FROM ai.embedding_jobs WHERE organization_id = %s",
            (organization_id,),
        ).fetchone()["n"]),
    }
    return {
        "schema_ready": True,
        "hnsw_index_exists": bool(hnsw_exists),
        "database_size_bytes": size,
        "existing_rows": counts,
    }


def _json_value(row: dict[str, Any], key: str) -> Any:
    value = row.get(key)
    return Jsonb(value if value is not None else {})


def _copy_stream(
    source: psycopg.Connection,
    target_cursor: psycopg.Cursor,
    *,
    source_sql: str,
    target_sql: str,
    organization_id: str,
    transform: Callable[[dict[str, Any]], tuple[Any, ...]],
    label: str,
) -> int:
    copied = 0
    with source.cursor(name=f"rag_export_{label}") as cursor:
        cursor.execute(source_sql, (organization_id,))
        while True:
            rows = cursor.fetchmany(BATCH_SIZE)
            if not rows:
                break
            target_cursor.executemany(target_sql, [transform(row) for row in rows])
            copied += len(rows)
            print(f"Copied {label}: {copied}")
    return copied


def promote(organization_id: str, *, apply: bool) -> dict[str, Any]:
    load_dotenv(Path(__file__).resolve().parent / ".env", override=False)

    source_url = os.getenv("SUPABASE_DB_URL", "").strip()
    target_url = os.getenv("RAG_TARGET_DB_URL", "").strip()
    if not source_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("SUPABASE_DB_URL must point to the local source PostgreSQL database.")
    if not target_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("RAG_TARGET_DB_URL must point to hosted TICRivalmap Session Pooler.")

    with _connect_source(source_url) as source, _connect_target(target_url) as target:
        source_stats = _source_stats(source, organization_id)
        target_stats = _target_stats(target, organization_id)

        estimate_payload = math.ceil(
            source_stats["copy_payload_bytes_without_hnsw_or_job_history"]
            * STORAGE_ESTIMATE_HEADROOM
        )
        projected_bytes = target_stats["database_size_bytes"] + estimate_payload
        report = {
            "organization_id": organization_id,
            "mode": "apply" if apply else "dry_run",
            "source": source_stats,
            "target": target_stats,
            "estimated_copy_payload_with_15pct_headroom_bytes": estimate_payload,
            "estimated_copy_payload_with_15pct_headroom_mb": round(
                estimate_payload / (1024 * 1024), 2
            ),
            "projected_target_database_bytes": projected_bytes,
            "projected_target_database_mb": round(projected_bytes / (1024 * 1024), 2),
            "free_plan_safety_ceiling_mb": round(
                FREE_PLAN_HEADROOM_BYTES / (1024 * 1024), 2
            ),
            "embedding_jobs_history_copied": 0,
            "openai_api_calls": 0,
            "canonical_source_table_writes": 0,
        }

        if source_stats["missing_embeddings"]:
            raise RuntimeError("Source corpus still has chunks without embeddings; promotion stopped.")
        if not target_stats["schema_ready"]:
            report["ready_to_promote"] = False
            report["blocker"] = "Hosted ai schema is missing. Apply migration 005 first."
            if apply:
                raise RuntimeError(report["blocker"])
            return report
        if target_stats["hnsw_index_exists"]:
            report["ready_to_promote"] = False
            report["blocker"] = (
                "Hosted HNSW index still exists. Apply migration 006 storage profile first."
            )
            if apply:
                raise RuntimeError(report["blocker"])
            return report
        if any(int(value) > 0 for value in target_stats["existing_rows"].values()):
            report["ready_to_promote"] = False
            report["blocker"] = (
                "The target already contains RAG rows for this workspace. "
                "Refusing to mix or overwrite an existing hosted corpus."
            )
            if apply:
                raise RuntimeError(report["blocker"])
            return report
        if projected_bytes > FREE_PLAN_HEADROOM_BYTES:
            report["ready_to_promote"] = False
            report["blocker"] = (
                "Projected database size exceeds the 450 MiB safety ceiling. "
                "No rows were copied; review storage before proceeding."
            )
            if apply:
                raise RuntimeError(report["blocker"])
            return report

        report["ready_to_promote"] = True
        if not apply:
            return report

        docs_sql = """
            SELECT id, organization_id, competitor_id, source_schema, source_table,
                   source_record_id, document_type, title, content, source_name,
                   source_type, canonical_url, source_published_at, source_date_status,
                   source_reliability, confidence, importance, content_hash, metadata,
                   is_active, indexed_at, created_at, updated_at
            FROM ai.rag_documents
            WHERE organization_id = %s
            ORDER BY id
        """
        docs_insert = """
            INSERT INTO ai.rag_documents (
                id, organization_id, competitor_id, source_schema, source_table,
                source_record_id, document_type, title, content, source_name,
                source_type, canonical_url, source_published_at, source_date_status,
                source_reliability, confidence, importance, content_hash, metadata,
                is_active, indexed_at, created_at, updated_at
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s, %s, %s
            ) ON CONFLICT DO NOTHING
        """
        pillar_sql = """
            SELECT organization_id, document_id, pillar_slug, assigned_by,
                   confidence, created_at
            FROM ai.document_pillars
            WHERE organization_id = %s
            ORDER BY document_id, pillar_slug
        """
        pillar_insert = """
            INSERT INTO ai.document_pillars (
                organization_id, document_id, pillar_slug, assigned_by, confidence, created_at
            ) VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT DO NOTHING
        """
        chunk_sql = """
            SELECT id, organization_id, document_id, chunk_index, content,
                   content_hash, embedding::text AS embedding_text, embedding_model,
                   embedding_created_at, metadata, created_at, updated_at
            FROM ai.rag_chunks
            WHERE organization_id = %s
            ORDER BY id
        """
        chunk_insert = """
            INSERT INTO ai.rag_chunks (
                id, organization_id, document_id, chunk_index, content, content_hash,
                embedding, embedding_model, embedding_created_at, metadata, created_at, updated_at
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s::extensions.vector, %s, %s, %s, %s, %s
            ) ON CONFLICT DO NOTHING
        """

        copied = {}
        with target.transaction():
            with target.cursor() as target_cursor:
                copied["documents"] = _copy_stream(
                    source, target_cursor,
                    source_sql=docs_sql, target_sql=docs_insert,
                    organization_id=organization_id,
                    transform=lambda row: tuple(
                        _json_value(row, "metadata") if key == "metadata" else row[key]
                        for key in DOCUMENT_COLUMNS
                    ),
                    label="documents",
                )
                copied["pillar_links"] = _copy_stream(
                    source, target_cursor,
                    source_sql=pillar_sql, target_sql=pillar_insert,
                    organization_id=organization_id,
                    transform=lambda row: tuple(row[key] for key in PILLAR_COLUMNS),
                    label="pillar links",
                )
                copied["chunks"] = _copy_stream(
                    source, target_cursor,
                    source_sql=chunk_sql, target_sql=chunk_insert,
                    organization_id=organization_id,
                    transform=lambda row: tuple(
                        (
                            row["embedding_text"] if key == "embedding"
                            else _json_value(row, "metadata") if key == "metadata"
                            else row[key]
                        )
                        for key in CHUNK_COLUMNS
                    ),
                    label="chunks with full-precision stored vectors",
                )

        report["copied"] = copied
        target_after = _target_stats(target, organization_id)
        report["target_after"] = target_after
        if (
            target_after["existing_rows"]["documents"] != source_stats["documents"]
            or target_after["existing_rows"]["chunks"] != source_stats["chunks"]
            or target_after["existing_rows"]["pillar_links"] != source_stats["pillar_links"]
            or target_after["existing_rows"]["embedding_jobs"] != 0
            or target_after["hnsw_index_exists"]
        ):
            raise RuntimeError("Hosted row counts or storage profile do not match the promoted corpus.")

        return report


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Copy existing RAG documents and full-precision vectors to hosted TICRivalmap."
    )
    parser.add_argument("--organization-id", default=ORG_ID_DEFAULT)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Perform the copy. Without this flag, the command only reports counts and projected size.",
    )
    args = parser.parse_args()
    print(json.dumps(promote(args.organization_id, apply=args.apply), indent=2, default=str))


if __name__ == "__main__":
    main()
