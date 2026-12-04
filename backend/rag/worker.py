"""Background worker that claims embedding jobs with SKIP LOCKED."""
from __future__ import annotations

import os
from typing import Any

from openai import OpenAI

from rag.db import connect, vector_literal


def _claim_jobs(batch_size: int, worker_id: str) -> list[dict[str, Any]]:
    with connect() as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    WITH due AS (
                        SELECT id
                        FROM ai.embedding_jobs
                        WHERE (
                            (status IN ('pending', 'retrying') AND run_after <= now())
                            OR (status = 'processing' AND locked_at < now() - interval '20 minutes')
                          )
                          AND attempt_count < max_attempts
                        ORDER BY run_after, created_at
                        FOR UPDATE SKIP LOCKED
                        LIMIT %s
                    )
                    UPDATE ai.embedding_jobs AS job
                    SET status = 'processing',
                        attempt_count = job.attempt_count + 1,
                        locked_at = now(),
                        locked_by = %s,
                        started_at = COALESCE(job.started_at, now()),
                        last_error = NULL
                    FROM due
                    WHERE job.id = due.id
                    RETURNING job.id, job.organization_id, job.document_id,
                              job.content_hash, job.attempt_count, job.max_attempts
                    """,
                    (max(1, min(batch_size, 100)), worker_id),
                )
                return list(cursor.fetchall())


def _load_missing_chunks(organization_id: str, document_id: str, content_hash: str) -> list[dict[str, Any]]:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT c.id, c.content
                FROM ai.rag_chunks AS c
                JOIN ai.rag_documents AS d
                  ON d.id = c.document_id AND d.organization_id = c.organization_id
                WHERE c.organization_id = %s
                  AND c.document_id = %s
                  AND c.embedding IS NULL
                  AND d.is_active = true
                  AND d.content_hash = %s
                ORDER BY c.chunk_index
                """,
                (organization_id, document_id, content_hash),
            )
            return list(cursor.fetchall())


def _save_embeddings(organization_id: str, model: str, items: list[dict[str, Any]], vectors: list[list[float]]) -> None:
    if len(items) != len(vectors):
        raise ValueError("Embedding API response count does not match the requested chunks.")
    with connect() as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                for item, embedding in zip(items, vectors):
                    cursor.execute(
                        """
                        UPDATE ai.rag_chunks
                        SET embedding = %s::extensions.vector,
                            embedding_model = %s,
                            embedding_created_at = now(),
                            updated_at = now()
                        WHERE id = %s AND organization_id = %s
                        """,
                        (vector_literal(embedding), model, item["id"], organization_id),
                    )


def _complete(job_id: str) -> None:
    with connect() as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    UPDATE ai.embedding_jobs
                    SET status = 'completed', completed_at = now(),
                        locked_at = NULL, locked_by = NULL, last_error = NULL
                    WHERE id = %s
                    """,
                    (job_id,),
                )


def _fail(job: dict[str, Any], error: Exception) -> None:
    message = f"{type(error).__name__}: {error}"[:2000]
    attempts = int(job["attempt_count"])
    max_attempts = int(job["max_attempts"])
    next_status = "retrying" if attempts < max_attempts else "failed"
    delay_seconds = min(3600, 30 * (2 ** max(0, attempts - 1)))
    with connect() as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    UPDATE ai.embedding_jobs
                    SET status = %s,
                        run_after = now() + (%s * interval '1 second'),
                        locked_at = NULL, locked_by = NULL, last_error = %s
                    WHERE id = %s
                    """,
                    (next_status, delay_seconds, message, job["id"]),
                )


def process_jobs(batch_size: int = 10, worker_id: str | None = None) -> dict[str, Any]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is required to generate RivalMap embeddings.")
    model = os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small").strip()
    if model != "text-embedding-3-small":
        raise RuntimeError(
            "The Phase 1 vector column is 1536 dimensions; use text-embedding-3-small "
            "until a separately reviewed migration changes the vector dimensions."
        )
    client = OpenAI(api_key=api_key)
    jobs = _claim_jobs(batch_size, worker_id or f"rag-worker-{os.getpid()}")
    summary = {"claimed": len(jobs), "completed": 0, "failed_or_requeued": 0, "chunks_embedded": 0}
    for job in jobs:
        try:
            chunks = _load_missing_chunks(
                str(job["organization_id"]),
                str(job["document_id"]),
                str(job["content_hash"]),
            )
            # Process moderately sized batches to bound request size and retries.
            for start in range(0, len(chunks), 64):
                items = chunks[start:start + 64]
                response = client.embeddings.create(
                    model=model,
                    input=[item["content"] for item in items],
                )
                ordered = sorted(response.data, key=lambda item: item.index)
                vectors = [item.embedding for item in ordered]
                _save_embeddings(str(job["organization_id"]), model, items, vectors)
                summary["chunks_embedded"] += len(items)
            _complete(str(job["id"]))
            summary["completed"] += 1
        except Exception as exc:
            _fail(job, exc)
            summary["failed_or_requeued"] += 1
    return summary
