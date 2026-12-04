from __future__ import annotations

import pytest

from rag.db import RagConfigurationError, get_database_url, vector_literal
from fastapi import HTTPException

from rag.api import _resolve_organization, _validate_filters
from rag.indexer import _normalised_score, split_chunks
from rag.sources import PILLAR_SLUGS, SOURCES, build_document, classify_pillars, resolve_competitor_id


def test_all_canonical_tic_pillars_are_supported():
    assert len(PILLAR_SLUGS) == 12
    assert len(set(PILLAR_SLUGS)) == 12


def test_source_adapters_only_use_known_public_tic_tables():
    tables = {source.table for source in SOURCES}
    assert {
        "competitors", "developments", "financial_facts", "news_items",
        "hiring_jobs", "career_jobs", "news_events", "technology_intelligence_findings",
        "industrial_facilities", "social_posts", "business_model_canvases",
        "technology_assets", "technology_scans", "technology_change_history",
        "technology_competitor_current_summary", "technology_evidence",
    }.issubset(tables)


def test_technology_view_adapters_use_stable_source_record_ids():
    change_spec = next(spec for spec in SOURCES if spec.table == "technology_change_history")
    change = build_document(
        {
            "change_event_id": "event-a",
            "technology": "Kubernetes",
            "change_type": "added",
            "current_value": {"version": "1.31"},
        },
        change_spec,
        "competitor-a",
    )
    summary_spec = next(spec for spec in SOURCES if spec.table == "technology_competitor_current_summary")
    summary = build_document(
        {
            "competitor_id": "competitor-a",
            "competitor_name": "Bureau Veritas",
            "asset_count": 50,
            "technology_count": 20,
        },
        summary_spec,
        "competitor-a",
    )
    assert change is not None and change["source_record_id"] == "event-a"
    assert summary is not None and summary["source_record_id"] == "competitor-a"
    assert "technology-intelligence" in change["pillar_slugs"]


def test_dynamic_classifier_assigns_ma_commercial_client_and_threat_pillars():
    pillars = classify_pillars(
        ("market-competitive",),
        {
            "title": "Acquisition and joint venture announcement",
            "summary": "New customer contract after a cyber security incident",
        },
    )
    assert "market-competitive" in pillars
    assert "ma-intelligence" in pillars
    assert "commercial-intelligence" in pillars
    assert "business-clients-intelligence" in pillars
    assert "threat-predictive-ai" in pillars


def test_competitor_profile_uses_its_own_id_as_competitor_scope():
    source = next(spec for spec in SOURCES if spec.table == "competitors")
    competitors = [{"id": "comp-a", "name": "Bureau Veritas", "slug": "bureau-veritas"}]
    assert resolve_competitor_id({"id": "comp-a", "name": "Bureau Veritas"}, source, competitors) == "comp-a"


def test_company_reference_only_resolves_to_current_workspace_competitors():
    source = next(spec for spec in SOURCES if spec.table == "developments")
    competitors = [
        {"id": "comp-a", "name": "Bureau Veritas", "slug": "bureau-veritas"},
        {"id": "comp-b", "name": "SGS", "slug": "sgs"},
    ]
    assert resolve_competitor_id({"company_id": "comp-a"}, source, competitors) == "comp-a"
    assert resolve_competitor_id({"company_id": "sgs"}, source, competitors) == "comp-b"
    assert resolve_competitor_id({"company_id": "outside-tenant"}, source, competitors) is None


def test_career_jobs_resolve_company_refs_within_the_current_workspace():
    source = next(spec for spec in SOURCES if spec.table == "career_jobs")
    competitors = [{"id": "comp-a", "name": "Bureau Veritas", "slug": "bureau-veritas"}]
    assert resolve_competitor_id({"company_id": "comp-a"}, source, competitors) == "comp-a"
    assert resolve_competitor_id({"company_id": "outside-tenant"}, source, competitors) is None


def test_document_projection_hashes_only_the_canonical_projection():
    source = next(spec for spec in SOURCES if spec.table == "technology_intelligence_findings")
    row = {
        "id": "finding-1",
        "item_name": "Cloud platform",
        "description": "A technology finding",
        "category": "cloud",
        "confidence": 0.9,
        "source_url": "https://example.com",
        "source_published_at": "2026-12-01T00:00:00Z",
    }
    first = build_document(row, source, "competitor-1")
    second = build_document({**row, "unused_field": "irrelevant"}, source, "competitor-1")
    changed = build_document({**row, "description": "A materially changed finding"}, source, "competitor-1")
    assert first is not None and second is not None and changed is not None
    assert first["content_hash"] == second["content_hash"]
    assert first["content_hash"] != changed["content_hash"]
    assert first["competitor_id"] == "competitor-1"
    assert "technology-intelligence" in first["pillar_slugs"]
    assert first["content"].startswith("Title: Cloud platform")


def test_chunker_has_overlap_without_empty_chunks(monkeypatch):
    import rag.indexer as indexer

    monkeypatch.setattr(indexer, "CHUNK_WORDS", 5)
    monkeypatch.setattr(indexer, "CHUNK_OVERLAP_WORDS", 1)
    chunks = split_chunks("one two three four five six seven eight nine ten")
    assert chunks == ["one two three four five", "five six seven eight nine", "nine ten"]
    assert all(chunk.strip() for chunk in chunks)


def test_database_url_fails_closed_when_not_configured(monkeypatch):
    monkeypatch.delenv("SUPABASE_DB_URL", raising=False)
    with pytest.raises(RagConfigurationError):
        get_database_url()


def test_database_url_requires_postgres_scheme(monkeypatch):
    monkeypatch.setenv("SUPABASE_DB_URL", "https://not-a-postgres-url")
    with pytest.raises(RagConfigurationError):
        get_database_url()


def test_vector_literal_enforces_the_phase_one_dimension():
    assert vector_literal([0.0] * 1536).startswith("[0,0")
    with pytest.raises(ValueError):
        vector_literal([0.0] * 3)


def test_reliability_and_confidence_scores_are_normalised_to_zero_one():
    assert _normalised_score(0.92) == pytest.approx(0.92)
    assert _normalised_score(92) == pytest.approx(0.92)
    assert _normalised_score(-1) is None
    assert _normalised_score(101) is None



class FakeQuery:
    def __init__(self, rows):
        self.rows = rows

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, column, value):
        self.rows = [row for row in self.rows if str(row.get(column)) == str(value)]
        return self

    def in_(self, column, values):
        allowed = {str(value) for value in values}
        self.rows = [row for row in self.rows if str(row.get(column)) in allowed]
        return self

    def execute(self):
        from types import SimpleNamespace
        return SimpleNamespace(data=self.rows)


class FakeSupabase:
    def __init__(self, memberships, competitors):
        self.tables = {
            "organization_members": memberships,
            "competitors": competitors,
        }

    def table(self, name):
        return FakeQuery(list(self.tables[name]))


def test_workspace_is_resolved_from_authenticated_membership(monkeypatch):
    import rag.api as rag_api

    fake = FakeSupabase(
        memberships=[{"user_id": "user-a", "organization_id": "org-a"}],
        competitors=[],
    )
    monkeypatch.setattr(rag_api, "get_supabase", lambda: fake)
    assert _resolve_organization("user-a", None) == "org-a"


def test_client_cannot_select_another_workspace(monkeypatch):
    import rag.api as rag_api

    fake = FakeSupabase(
        memberships=[{"user_id": "user-a", "organization_id": "org-a"}],
        competitors=[],
    )
    monkeypatch.setattr(rag_api, "get_supabase", lambda: fake)
    with pytest.raises(HTTPException) as error:
        _resolve_organization("user-a", "org-b")
    assert error.value.status_code == 403


def test_competitor_filter_is_checked_against_the_resolved_workspace(monkeypatch):
    import rag.api as rag_api

    fake = FakeSupabase(
        memberships=[{"user_id": "user-a", "organization_id": "org-a"}],
        competitors=[{"id": "comp-a", "organization_id": "org-a"}],
    )
    monkeypatch.setattr(rag_api, "get_supabase", lambda: fake)
    with pytest.raises(HTTPException) as error:
        _validate_filters("org-a", [], ["comp-b"])
    assert error.value.status_code == 403


def test_pillar_filter_rejects_unknown_slugs():
    with pytest.raises(HTTPException) as error:
        _validate_filters("org-a", ["not-a-tic-pillar"], [])
    assert error.value.status_code == 422



class PreviewQuery:
    def __init__(self, rows):
        self.rows = list(rows)

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, column, value):
        self.rows = [row for row in self.rows if str(row.get(column)) == str(value)]
        return self

    def in_(self, column, values):
        allowed = {str(value) for value in values}
        self.rows = [row for row in self.rows if str(row.get(column)) in allowed]
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.rows = self.rows[start:end + 1]
        return self

    def execute(self):
        from types import SimpleNamespace
        return SimpleNamespace(data=self.rows)


class PreviewSupabase:
    def __init__(self, tables):
        self.tables = tables

    def table(self, name):
        return PreviewQuery(self.tables.get(name, []))


def test_dry_run_previews_documents_and_chunks_without_database_or_openai(monkeypatch):
    import rag.indexer as indexer_module

    organization_id = "org-a"
    competitor_id = "comp-a"
    fake = PreviewSupabase({
        "competitors": [{
            "id": competitor_id,
            "organization_id": organization_id,
            "name": "Bureau Veritas",
            "slug": "bureau-veritas",
        }],
        "developments": [{
            "id": "dev-1",
            "company_id": "bureau-veritas",
            "title": "New laboratory opening",
            "summary": "Bureau Veritas opened a new laboratory.",
        }],
        "hiring_jobs": [{
            "id": "job-1",
            "organization_id": organization_id,
            "competitor_id": competitor_id,
            "title": "Laboratory Manager",
            "description": "Manage laboratory operations.",
            "canonical_url": "https://careers.example.com/job/1",
        }],
        "career_jobs": [{
            "id": "career-job-1",
            "organization_id": organization_id,
            "company_id": competitor_id,
            "title": "Laboratory Manager",
            "canonical_url": "https://careers.example.com/job/1",
        }],
        "news_events": [{
            "id": "event-1",
            "company_id": "bureau-veritas",
            "title": "New laboratory opening",
            "summary": "Duplicate of the canonical development row.",
        }],
        "technology_current_detections": [],
    })

    def no_database_connection():
        raise AssertionError("dry-run must not open PostgreSQL")

    monkeypatch.setattr(indexer_module, "connect", no_database_connection)
    result = indexer_module.RagIndexer(fake).preview_organization(organization_id)

    assert result["dry_run"] is True
    assert result["database_writes"] == 0
    assert result["openai_api_calls"] == 0
    assert result["competitors_seen"] == 1
    assert result["totals"]["documents"] == 3
    assert result["totals"]["estimated_chunks"] == 3
    assert result["totals"]["skipped"] == 2
    assert result["tables"]["developments"]["documents"] == 1
    assert result["tables"]["hiring_jobs"]["documents"] == 1
    assert result["tables"]["career_jobs"]["documents"] == 0
    assert result["tables"]["career_jobs"]["skipped"] == 1
    assert result["tables"]["news_events"]["documents"] == 0
    assert result["tables"]["news_events"]["skipped"] == 1
