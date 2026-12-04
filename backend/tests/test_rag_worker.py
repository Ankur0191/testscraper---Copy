from __future__ import annotations

from types import SimpleNamespace

from rag import worker


def _job(job_id: str) -> dict:
    return {
        "id": job_id,
        "organization_id": "org-a",
        "document_id": f"doc-{job_id}",
        "content_hash": f"hash-{job_id}",
        "attempt_count": 1,
        "max_attempts": 4,
    }


def _chunk(chunk_id: str, job_id: str) -> dict:
    return {
        "id": chunk_id,
        "job_id": job_id,
        "organization_id": "org-a",
        "document_id": f"doc-{job_id}",
        "chunk_index": 0,
        "content": f"content for {chunk_id}",
    }


class FakeEmbeddings:
    def __init__(self, *, fail_on_call: int | None = None):
        self.calls: list[list[str]] = []
        self.fail_on_call = fail_on_call

    def create(self, *, model: str, input: list[str]):
        self.calls.append(list(input))
        if self.fail_on_call == len(self.calls):
            raise RuntimeError("simulated API failure")
        return SimpleNamespace(
            data=[
                SimpleNamespace(index=index, embedding=[float(index)] * 1536)
                for index, _ in enumerate(input)
            ]
        )


class FakeOpenAI:
    def __init__(self, embeddings: FakeEmbeddings):
        self.embeddings = embeddings


def test_worker_batches_chunks_across_documents_and_respects_batch_size(monkeypatch):
    jobs = [_job("job-1"), _job("job-2"), _job("job-3")]
    chunks = [
        _chunk("chunk-1", "job-1"),
        _chunk("chunk-2", "job-2"),
        _chunk("chunk-3", "job-2"),
        _chunk("chunk-4", "job-3"),
        _chunk("chunk-5", "job-3"),
    ]
    embeddings = FakeEmbeddings()
    saved_chunk_ids: list[str] = []
    completed: list[str] = []
    failed: list[str] = []
    claimed_limits: list[int] = []

    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(worker, "OpenAI", lambda **_kwargs: FakeOpenAI(embeddings))

    def claim(limit: int, _worker_id: str):
        claimed_limits.append(limit)
        return jobs[:limit]

    monkeypatch.setattr(worker, "_claim_jobs", claim)
    monkeypatch.setattr(worker, "_load_missing_chunks", lambda _jobs: chunks)
    monkeypatch.setattr(
        worker,
        "_save_embeddings",
        lambda _model, items, _vectors: saved_chunk_ids.extend(item["id"] for item in items),
    )
    monkeypatch.setattr(worker, "_complete_many", lambda job_ids: completed.extend(job_ids))
    monkeypatch.setattr(worker, "_fail", lambda job, _error: failed.append(job["id"]))

    result = worker.process_jobs(
        batch_size=3,
        worker_id="test-worker",
        max_jobs=3,
        chunk_batch_size=4,
    )

    assert [len(call) for call in embeddings.calls] == [4, 1]
    assert result["claimed"] == 3
    assert result["completed"] == 3
    assert result["failed_or_requeued"] == 0
    assert result["chunks_embedded"] == 5
    assert result["api_requests"] == 2
    assert saved_chunk_ids == [f"chunk-{index}" for index in range(1, 6)]
    assert set(completed) == {"job-1", "job-2", "job-3"}
    assert failed == []
    assert claimed_limits == [3]


def test_worker_requeues_every_document_touched_by_a_failed_chunk_batch(monkeypatch):
    jobs = [_job("job-1"), _job("job-2"), _job("job-3")]
    chunks = [
        _chunk("chunk-1", "job-1"),
        _chunk("chunk-2", "job-2"),
        _chunk("chunk-3", "job-2"),
        _chunk("chunk-4", "job-3"),
    ]
    embeddings = FakeEmbeddings(fail_on_call=2)
    completed: list[str] = []
    failed: list[str] = []
    saved_chunk_ids: list[str] = []

    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(worker, "OpenAI", lambda **_kwargs: FakeOpenAI(embeddings))
    monkeypatch.setattr(worker, "_claim_jobs", lambda _limit, _worker_id: jobs)
    monkeypatch.setattr(worker, "_load_missing_chunks", lambda _jobs: chunks)
    monkeypatch.setattr(
        worker,
        "_save_embeddings",
        lambda _model, items, _vectors: saved_chunk_ids.extend(item["id"] for item in items),
    )
    monkeypatch.setattr(worker, "_complete_many", lambda job_ids: completed.extend(job_ids))
    monkeypatch.setattr(worker, "_fail", lambda job, _error: failed.append(job["id"]))

    result = worker.process_jobs(
        batch_size=3,
        worker_id="test-worker",
        max_jobs=3,
        chunk_batch_size=2,
    )

    assert result["api_requests"] == 2
    assert result["chunks_embedded"] == 2
    assert result["completed"] == 1
    assert result["failed_or_requeued"] == 2
    assert completed == ["job-1"]
    assert set(failed) == {"job-2", "job-3"}
    assert saved_chunk_ids == ["chunk-1", "chunk-2"]
