"""Incremental projection of tenant-scoped Supabase records into ai.rag_*."""
from __future__ import annotations

import os
from datetime import datetime
from typing import Any

from rag.db import connect, jsonb
from rag.sources import SOURCES, SourceSpec, build_document, resolve_competitor_id
from supabase_client import get_supabase

PAGE_SIZE = 500
CHUNK_WORDS = int(os.getenv("RAG_CHUNK_WORDS", "500"))
CHUNK_OVERLAP_WORDS = int(os.getenv("RAG_CHUNK_OVERLAP_WORDS", "60"))


def split_chunks(content: str) -> list[str]:
    words = content.split()
    if not words:
        return []
    size = max(1, CHUNK_WORDS)
    overlap = max(0, min(CHUNK_OVERLAP_WORDS, size // 3))
    step = size - overlap
    return [" ".join(words[start:start + size]) for start in range(0, len(words), step)]


def _timestamp(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    text = str(value).strip()
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        return parsed
    except ValueError:
        return None


def _number(value: Any) -> float | None:
    try:
        return None if value is None else float(value)
    except (TypeError, ValueError):
        return None


def _normalised_score(value: Any) -> float | None:
    score = _number(value)
    if score is None:
        return None
    if 1 < score <= 100:
        score /= 100
    return score if 0 <= score <= 1 else None


def _job_url_key(value: Any) -> str | None:
    if not value:
        return None
    return str(value).strip().rstrip("/").lower() or None


def _development_event_key(row: dict[str, Any]) -> tuple[str, str] | None:
    company = str(row.get("company_id") or row.get("company_name") or "").strip().lower()
    title = " ".join(str(row.get("title") or "").lower().split())
    return (company, title) if company and title else None


class RagIndexer:
    def __init__(self, supabase_client=None):
        self.supabase = supabase_client or get_supabase()

    def _competitors(self, organization_id: str) -> list[dict[str, Any]]:
        response = (
            self.supabase.table("competitors")
            .select("id,name,slug,domain")
            .eq("organization_id", organization_id)
            .execute()
        )
        return response.data or []

    def _technology_evidence_rows(self, organization_id: str):
        """Join current tenant detections to evidence by IDs before indexing.

        technology_evidence has no tenant key. Its rows are only fetched after
        detection IDs have been obtained from the organization-filtered view.
        One RAG document is emitted per current detection with all its evidence.
        """
        offset = 0
        while True:
            detection_response = (
                self.supabase.table("technology_current_detections")
                .select("*")
                .eq("organization_id", organization_id)
                .order("detection_id")
                .range(offset, offset + PAGE_SIZE - 1)
                .execute()
            )
            detections = detection_response.data or []
            if not detections:
                break

            for start in range(0, len(detections), 100):
                detection_batch = detections[start:start + 100]
                detection_ids = [
                    str(row["detection_id"])
                    for row in detection_batch
                    if row.get("detection_id")
                ]
                evidence_by_detection: dict[str, list[dict[str, Any]]] = {
                    detection_id: [] for detection_id in detection_ids
                }
                evidence_offset = 0
                while detection_ids:
                    evidence_response = (
                        self.supabase.table("technology_evidence")
                        .select("id,detection_id,evidence_group,evidence_type,evidence_value,weight,created_at")
                        .in_("detection_id", detection_ids)
                        .order("id")
                        .range(evidence_offset, evidence_offset + PAGE_SIZE - 1)
                        .execute()
                    )
                    evidence_rows = evidence_response.data or []
                    for evidence in evidence_rows:
                        detection_key = str(evidence.get("detection_id"))
                        if detection_key in evidence_by_detection:
                            evidence_by_detection[detection_key].append({
                                "evidence_group": evidence.get("evidence_group"),
                                "evidence_type": evidence.get("evidence_type"),
                                "evidence_value": evidence.get("evidence_value"),
                                "weight": evidence.get("weight"),
                                "created_at": evidence.get("created_at"),
                            })
                    if len(evidence_rows) < PAGE_SIZE:
                        break
                    evidence_offset += PAGE_SIZE

                for detection in detection_batch:
                    detection_id = str(detection.get("detection_id") or "")
                    if not detection_id:
                        continue
                    evidence_items = evidence_by_detection.get(detection_id, [])
                    evidence_items.sort(
                        key=lambda item: (
                            str(item.get("evidence_group") or ""),
                            str(item.get("evidence_type") or ""),
                            str(item.get("evidence_value") or ""),
                        )
                    )
                    yield {
                        **detection,
                        "id": detection_id,
                        "evidence_items": evidence_items,
                    }

            if len(detections) < PAGE_SIZE:
                break
            offset += PAGE_SIZE

    def _rows(self, spec: SourceSpec, organization_id: str, competitors: list[dict[str, Any]]):
        if spec.scope == "technology_evidence":
            yield from self._technology_evidence_rows(organization_id)
            return

        competitor_ids = [str(row["id"]) for row in competitors if row.get("id")]
        if spec.scope in ("competitor", "company_ref") and not competitor_ids:
            return
        refs = competitor_ids
        if spec.scope == "company_ref":
            refs = list(dict.fromkeys(
                competitor_ids
                + [str(c.get("slug")) for c in competitors if c.get("slug")]
                + [str(c.get("name")) for c in competitors if c.get("name")]
            ))
        offset = 0
        while True:
            query = self.supabase.table(spec.table).select("*")
            if spec.scope == "organization":
                query = query.eq("organization_id", organization_id)
            elif spec.scope == "competitor":
                query = query.in_("competitor_id", competitor_ids)
            elif spec.scope == "company_ref":
                query = query.in_(spec.competitor_field or "company_id", refs)
            response = query.order(spec.id_field).range(offset, offset + PAGE_SIZE - 1).execute()
            batch = response.data or []
            for row in batch:
                yield row
            if len(batch) < PAGE_SIZE:
                break
            offset += PAGE_SIZE

    def preview_organization(self, organization_id: str) -> dict[str, Any]:
        """Read-only corpus estimate; never opens PostgreSQL or calls OpenAI."""
        if not organization_id:
            raise ValueError("organization_id is required")
        competitors = self._competitors(organization_id)
        allowed_ids = {str(c["id"]) for c in competitors if c.get("id")}
        totals = {
            "fetched": 0,
            "documents": 0,
            "skipped": 0,
            "row_errors": 0,
            "characters": 0,
            "words": 0,
            "estimated_chunks": 0,
        }
        per_table: dict[str, dict[str, Any]] = {}
        seen_hiring_job_urls: set[str] = set()
        seen_development_events: set[tuple[str, str]] = set()

        for spec in SOURCES:
            table_counts: dict[str, Any] = {
                "fetched": 0,
                "documents": 0,
                "skipped": 0,
                "row_errors": 0,
                "characters": 0,
                "words": 0,
                "estimated_chunks": 0,
            }
            try:
                for row in self._rows(spec, organization_id, competitors):
                    table_counts["fetched"] += 1
                    totals["fetched"] += 1
                    try:
                        if spec.table == "career_jobs":
                            job_url = _job_url_key(row.get("canonical_url"))
                            if job_url and job_url in seen_hiring_job_urls:
                                table_counts["skipped"] += 1
                                totals["skipped"] += 1
                                continue
                        if spec.table == "news_events":
                            event_key = _development_event_key(row)
                            if event_key and event_key in seen_development_events:
                                table_counts["skipped"] += 1
                                totals["skipped"] += 1
                                continue
                        competitor_id = resolve_competitor_id(row, spec, competitors)
                        if competitor_id and competitor_id not in allowed_ids:
                            table_counts["skipped"] += 1
                            totals["skipped"] += 1
                            continue
                        if spec.scope in ("competitor", "company_ref", "technology_evidence") and not competitor_id:
                            table_counts["skipped"] += 1
                            totals["skipped"] += 1
                            continue
                        document = build_document(row, spec, competitor_id)
                        if not document:
                            table_counts["skipped"] += 1
                            totals["skipped"] += 1
                            continue
                        content = document["content"]
                        word_count = len(content.split())
                        chunk_count = len(split_chunks(content))
                        char_count = len(content)
                        table_counts["documents"] += 1
                        table_counts["characters"] += char_count
                        table_counts["words"] += word_count
                        table_counts["estimated_chunks"] += chunk_count
                        totals["documents"] += 1
                        totals["characters"] += char_count
                        totals["words"] += word_count
                        totals["estimated_chunks"] += chunk_count
                        if spec.table == "hiring_jobs":
                            job_url = _job_url_key(row.get("canonical_url"))
                            if job_url:
                                seen_hiring_job_urls.add(job_url)
                        if spec.table == "developments":
                            event_key = _development_event_key(row)
                            if event_key:
                                seen_development_events.add(event_key)
                    except Exception as row_exc:
                        table_counts["row_errors"] += 1
                        totals["row_errors"] += 1
                        table_counts["last_row_error"] = str(row_exc)[:300]
            except Exception as exc:
                table_counts["error"] = str(exc)[:500]
            per_table[spec.table] = table_counts

        return {
            "dry_run": True,
            "database_writes": 0,
            "openai_api_calls": 0,
            "organization_id": organization_id,
            "competitors_seen": len(competitors),
            "totals": totals,
            "tables": per_table,
        }

    def index_organization(self, organization_id: str) -> dict[str, Any]:
        if not organization_id:
            raise ValueError("organization_id is required")
        competitors = self._competitors(organization_id)
        allowed_ids = {str(c["id"]) for c in competitors if c.get("id")}
        counts = {
            "fetched": 0,
            "indexed": 0,
            "unchanged": 0,
            "skipped": 0,
            "chunks_created": 0,
            "jobs_queued": 0,
            "row_errors": 0,
        }
        per_table: dict[str, dict[str, Any]] = {}
        seen_hiring_job_urls: set[str] = set()
        seen_development_events: set[tuple[str, str]] = set()

        # Reuse one database session for the full indexing run. Each document is
        # still its own transaction so a single bad source row cannot abort the
        # rest of the workspace corpus.
        with connect() as connection:
            for spec in SOURCES:
                table_counts: dict[str, Any] = {
                    "fetched": 0,
                    "indexed": 0,
                    "unchanged": 0,
                    "skipped": 0,
                    "row_errors": 0,
                }
                try:
                    for row in self._rows(spec, organization_id, competitors):
                        table_counts["fetched"] += 1
                        counts["fetched"] += 1
                        try:
                            if spec.table == "career_jobs":
                                job_url = _job_url_key(row.get("canonical_url"))
                                if job_url and job_url in seen_hiring_job_urls:
                                    table_counts["skipped"] += 1
                                    counts["skipped"] += 1
                                    continue
                            if spec.table == "news_events":
                                event_key = _development_event_key(row)
                                if event_key and event_key in seen_development_events:
                                    table_counts["skipped"] += 1
                                    counts["skipped"] += 1
                                    continue
                            competitor_id = resolve_competitor_id(row, spec, competitors)
                            if competitor_id and competitor_id not in allowed_ids:
                                table_counts["skipped"] += 1
                                counts["skipped"] += 1
                                continue
                            if spec.scope in ("competitor", "company_ref", "technology_evidence") and not competitor_id:
                                table_counts["skipped"] += 1
                                counts["skipped"] += 1
                                continue
                            document = build_document(row, spec, competitor_id)
                            if not document:
                                table_counts["skipped"] += 1
                                counts["skipped"] += 1
                                continue
                            changed, chunk_count, job_queued = self._persist_document(
                                connection, organization_id, spec, document
                            )
                            if changed:
                                table_counts["indexed"] += 1
                                counts["indexed"] += 1
                            else:
                                table_counts["unchanged"] += 1
                                counts["unchanged"] += 1
                            counts["chunks_created"] += chunk_count
                            counts["jobs_queued"] += int(job_queued)
                            if spec.table == "hiring_jobs":
                                job_url = _job_url_key(row.get("canonical_url"))
                                if job_url:
                                    seen_hiring_job_urls.add(job_url)
                            if spec.table == "developments":
                                event_key = _development_event_key(row)
                                if event_key:
                                    seen_development_events.add(event_key)
                        except Exception as row_exc:
                            # Retain diagnostics without exposing source values.
                            table_counts["row_errors"] += 1
                            counts["row_errors"] += 1
                            table_counts["last_row_error"] = str(row_exc)[:300]
                except Exception as exc:
                    # A missing optional table or API permission issue must not
                    # stop other adapters from indexing the remaining pillars.
                    table_counts["error"] = str(exc)[:500]
                per_table[spec.table] = table_counts

        return {
            "organization_id": organization_id,
            "competitors_seen": len(competitors),
            "counts": counts,
            "tables": per_table,
        }

    def _persist_document(
        self,
        connection,
        organization_id: str,
        spec: SourceSpec,
        doc: dict[str, Any],
    ) -> tuple[bool, int, bool]:
        with connection.transaction():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO ai.rag_documents (
                        organization_id, competitor_id, source_schema, source_table,
                        source_record_id, document_type, title, content, source_name,
                        source_type, canonical_url, source_published_at,
                        source_date_status, source_reliability, confidence, importance,
                        content_hash, metadata, is_active, indexed_at
                    )
                    VALUES (
                        %s, %s, 'public', %s, %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s, %s, %s, %s, %s, true, now()
                    )
                    ON CONFLICT (organization_id, source_schema, source_table, source_record_id)
                    DO UPDATE SET
                        competitor_id = EXCLUDED.competitor_id,
                        document_type = EXCLUDED.document_type,
                        title = EXCLUDED.title,
                        content = EXCLUDED.content,
                        source_name = EXCLUDED.source_name,
                        source_type = EXCLUDED.source_type,
                        canonical_url = EXCLUDED.canonical_url,
                        source_published_at = EXCLUDED.source_published_at,
                        source_date_status = EXCLUDED.source_date_status,
                        source_reliability = EXCLUDED.source_reliability,
                        confidence = EXCLUDED.confidence,
                        importance = EXCLUDED.importance,
                        content_hash = EXCLUDED.content_hash,
                        metadata = EXCLUDED.metadata,
                        is_active = true,
                        indexed_at = now()
                    WHERE ai.rag_documents.content_hash IS DISTINCT FROM EXCLUDED.content_hash
                    RETURNING id
                    """,
                    (
                        organization_id, doc["competitor_id"], spec.table,
                        doc["source_record_id"], spec.table, doc["title"], doc["content"],
                        doc["source_name"], doc["source_type"], doc["canonical_url"],
                        _timestamp(doc["source_published_at"]), doc["source_date_status"],
                        _normalised_score(doc["source_reliability"]), _normalised_score(doc["confidence"]),
                        _number(doc["importance"]), doc["content_hash"], jsonb(doc["metadata"]),
                    ),
                )
                saved = cursor.fetchone()
                changed = saved is not None
                if changed:
                    document_id = saved["id"]
                else:
                    cursor.execute(
                        """
                        SELECT id FROM ai.rag_documents
                        WHERE organization_id = %s AND source_schema = 'public'
                          AND source_table = %s AND source_record_id = %s
                        """,
                        (organization_id, spec.table, doc["source_record_id"]),
                    )
                    existing = cursor.fetchone()
                    if not existing:
                        raise RuntimeError("RAG document disappeared after its upsert.")
                    document_id = existing["id"]

                if not changed:
                    return False, 0, False

                cursor.execute(
                    "DELETE FROM ai.document_pillars WHERE organization_id = %s AND document_id = %s",
                    (organization_id, document_id),
                )
                for pillar in doc["pillar_slugs"]:
                    cursor.execute(
                        """
                        INSERT INTO ai.document_pillars (organization_id, document_id, pillar_slug, assigned_by, confidence)
                        VALUES (%s, %s, %s, 'rule', 0.80)
                        ON CONFLICT DO NOTHING
                        """,
                        (organization_id, document_id, pillar),
                    )

                cursor.execute(
                    "DELETE FROM ai.rag_chunks WHERE organization_id = %s AND document_id = %s",
                    (organization_id, document_id),
                )
                chunks = split_chunks(doc["content"])
                for index, chunk in enumerate(chunks):
                    cursor.execute(
                        """
                        INSERT INTO ai.rag_chunks (
                            organization_id, document_id, chunk_index, content, content_hash,
                            embedding_model, metadata
                        ) VALUES (%s, %s, %s, %s, %s, 'text-embedding-3-small', %s)
                        """,
                        (
                            organization_id, document_id, index, chunk,
                            __import__("hashlib").sha256(chunk.encode("utf-8")).hexdigest(),
                            jsonb({"source_table": spec.table, "chunk_index": index}),
                        ),
                    )
                cursor.execute(
                    """
                    INSERT INTO ai.embedding_jobs (organization_id, document_id, job_type, content_hash)
                    VALUES (%s, %s, 'index_document', %s)
                    ON CONFLICT DO NOTHING
                    RETURNING id
                    """,
                    (organization_id, document_id, doc["content_hash"]),
                )
                job_queued = cursor.fetchone() is not None
                return True, len(chunks), job_queued
