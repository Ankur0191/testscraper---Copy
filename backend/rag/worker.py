"""Batched embedding worker for pending RivalMap RAG jobs.

Chunks from multiple documents are combined into each Embeddings API request.
A run is bounded by max_jobs; no unbounded drain happens by default.
"""
from __future__ import annotations

import os
from typing import Any

from openai import OpenAI

from rag.db import connect, vector_literal


DEFAULT_JOB_BATCH_SIZE = 64
DEFAULT_CHUNK_BATCH_SIZE = 64
MAX_CHUNK_BATCH_SIZE = 2048


def _claim_jobs(batch_size: int, worker_id: str) -> list[dict[str, Any]]:
    """Atomically lease due jobs; multiple workers can safely share the queue."""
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


def _load_missing_chunks(jobs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Load missing chunks for a claimed job batch in one database round-trip."""
    if not jobs:
        return []

    values_sql = ", ".join(
        ["(%s::uuid, %s::uuid, %s::uuid, %s::text)"] * len(jobs)
    )
    parameters: list[Any] = []
    for job in jobs:
        parameters.extend((
            job["id"],
            job["organization_id"],
            job["document_id"],
            job["content_hash"],
        ))

    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                WITH requested_jobs(job_id, organization_id, document_id, content_hash) AS (
                    VALUES {values_sql}
                )
                SELECT
                    chunks.id,
                    chunks.organization_id,
                    chunks.document_id,
                    chunks.chunk_index,
                    chunks.content,
                    requested.job_id
                FROM requested_jobs AS requested
                JOIN ai.rag_documents AS documents
                  ON documents.id = requested.document_id
                 AND documents.organization_id = requested.organization_id
                 AND documents.content_hash = requested.content_hash
                 AND documents.is_active = true
                JOIN ai.rag_chunks AS chunks
                  ON chunks.document_id = documents.id
                 AND chunks.organization_id = documents.organization_id
                WHERE chunks.embedding IS NULL
                ORDER BY requested.job_id, chunks.chunk_index
                """,
                parameters,
            )
            return list(cursor.fetchall())


def _save_embeddings(
    model: str,
    items: list[dict[str, Any]],
    vectors: list[list[float]],
) -> None:
    """Persist one successful API batch atomically across its documents."""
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
                        (
                            vector_literal(embedding),
                            model,
                            item["id"],
                            item["organization_id"],
                        ),
                    )
                    if cursor.rowcount != 1:
                        raise RuntimeError(
                            "A chunk disappeared or crossed its organization boundary during embedding save."
                        )


def _complete_many(job_ids: list[str]) -> None:
    if not job_ids:
        return
    with connect() as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                for job_id in job_ids:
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
    """Schedule retry with exponential backoff, or mark exhausted jobs failed."""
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


def process_jobs(
    batch_size: int = DEFAULT_JOB_BATCH_SIZE,
    worker_id: str | None = None,
    *,
    max_jobs: int = DEFAULT_JOB_BATCH_SIZE,
    chunk_batch_size: int = DEFAULT_CHUNK_BATCH_SIZE,
) -> dict[str, Any]:
    """Process a bounded number of jobs, batching their chunks across documents.

    Defaults intentionally process at most 64 document jobs per invocation.
    Operators can increase max_jobs explicitly after a successful pilot.
    """
    if batch_size < 1:
        raise ValueError("batch_size must be at least 1.")
    if max_jobs < 1:
        raise ValueError("max_jobs must be at least 1.")
    if not 1 <= chunk_batch_size <= MAX_CHUNK_BATCH_SIZE:
        raise ValueError(
            f"chunk_batch_size must be between 1 and {MAX_CHUNK_BATCH_SIZE}."
        )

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
    effective_worker_id = worker_id or f"rag-worker-{os.getpid()}"
    summary = {
        "claimed": 0,
        "completed": 0,
        "failed_or_requeued": 0,
        "chunks_embedded": 0,
        "api_requests": 0,
        "max_jobs": max_jobs,
        "chunk_batch_size": chunk_batch_size,
    }

    while summary["claimed"] < max_jobs:
        claim_limit = min(batch_size, max_jobs - summary["claimed"])
        jobs = _claim_jobs(claim_limit, effective_worker_id)
        if not jobs:
            break

        summary["claimed"] += len(jobs)
        job_errors: dict[str, Exception] = {}

        try:
            chunks = _load_missing_chunks(jobs)
        except Exception as exc:
            for job in jobs:
                job_errors[str(job["id"])] = exc
            chunks = []

        for start in range(0, len(chunks), chunk_batch_size):
            items = chunks[start:start + chunk_batch_size]
            try:
                response = client.embeddings.create(
                    model=model,
                    input=[item["content"] for item in items],
                )
                summary["api_requests"] += 1
                ordered = sorted(response.data, key=lambda item: item.index)
                if len(ordered) != len(items):
                    raise ValueError(
                        "Embedding API response count does not match the requested chunks."
                    )
                vectors = [item.embedding for item in ordered]
                _save_embeddings(model, items, vectors)
                summary["chunks_embedded"] += len(items)
            except Exception as exc:
                # A job may span more than one API batch. Keep it failed if any
                # of its chunks failed; successful chunks stay saved and are
                # skipped automatically on the next retry.
                for item in items:
                    job_errors.setdefault(str(item["job_id"]), exc)

        completed_ids = [
            str(job["id"])
            for job in jobs
            if str(job["id"]) not in job_errors
        ]
        failed_jobs = [
            job for job in jobs if str(job["id"]) in job_errors
        ]

        try:
            _complete_many(completed_ids)
            summary["completed"] += len(completed_ids)
        except Exception as exc:
            # Completion is retried via the normal job retry path if the status
            # update fails after embeddings were saved.
            failed_jobs.extend(
                job for job in jobs
                if str(job["id"]) in completed_ids
            )
            for job in failed_jobs:
                job_errors.setdefault(str(job["id"]), exc)

        for job in failed_jobs:
            error = job_errors.get(str(job["id"]))
            if error is None:
                continue
            _fail(job, error)
            summary["failed_or_requeued"] += 1

        # If all jobs in this lease batch were handled, continue only until the
        # operator's explicit max_jobs bound has been reached.
    return summary
