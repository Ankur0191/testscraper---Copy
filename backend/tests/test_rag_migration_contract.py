"""Static contract checks for the additive RivalMap RAG foundation migration.

These checks do not replace applying the migration to a disposable PostgreSQL
instance. They guard the security and tenant-scoping invariants while the
migration is staged for local database validation.
"""
from pathlib import Path
import re

MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "migrations"
    / "005_rag_foundation.sql"
)
SQL = MIGRATION.read_text(encoding="utf-8")
SQL_LOWER = SQL.lower()


def test_migration_is_transactional_and_additive():
    assert SQL_LOWER.lstrip().startswith("--")
    assert re.search(r"\bbegin\s*;", SQL_LOWER)
    assert re.search(r"\bcommit\s*;\s*$", SQL_LOWER)
    assert not re.search(r"\b(drop\s+table|truncate\s+table|delete\s+from\s+public\.)\b", SQL_LOWER)


def test_private_schema_and_service_role_only_grants():
    assert "create schema if not exists ai" in SQL_LOWER
    assert "revoke all on schema ai from public, anon, authenticated" in SQL_LOWER
    assert "grant usage on schema ai to service_role" in SQL_LOWER
    assert "revoke all privileges on all tables in schema ai from public, anon, authenticated" in SQL_LOWER
    assert "grant select, insert, update, delete on all tables in schema ai to service_role" in SQL_LOWER


def test_vector_and_hybrid_search_contract():
    assert "create extension if not exists vector with schema extensions" in SQL_LOWER
    assert "extensions.vector(1536)" in SQL_LOWER
    assert "using hnsw (embedding extensions.vector_cosine_ops)" in SQL_LOWER
    assert "create or replace function public.rag_hybrid_search" in SQL_LOWER
    assert "security invoker" in SQL_LOWER
    assert "operator(extensions.<=>)" in SQL_LOWER
    assert "websearch_to_tsquery" in SQL_LOWER
    assert "revoke all on function public.rag_hybrid_search" in SQL_LOWER
    assert "to service_role" in SQL_LOWER


def test_all_tic_pillars_are_supported():
    pillar_slugs = {
        "business-description",
        "financial-intelligence",
        "ma-intelligence",
        "business-insights",
        "governance-intelligence",
        "commercial-intelligence",
        "digital-social-intelligence",
        "business-clients-intelligence",
        "threat-predictive-ai",
        "corporate-intelligence",
        "technology-intelligence",
        "market-competitive",
    }
    section = SQL_LOWER.split("create table if not exists ai.document_pillars", 1)[1].split(");", 1)[0]
    for slug in pillar_slugs:
        assert f"'{slug}'" in section


def test_every_ai_table_has_rls_and_tenant_columns():
    for table in (
        "rag_documents",
        "document_pillars",
        "rag_chunks",
        "embedding_jobs",
        "conversations",
        "messages",
        "message_citations",
    ):
        assert f"alter table ai.{table} enable row level security" in SQL_LOWER
    for table in ("rag_documents", "rag_chunks", "embedding_jobs", "conversations", "messages", "message_citations"):
        function_definition = SQL.split(
        "CREATE OR REPLACE FUNCTION public.rag_hybrid_search", 1
    )[1]
    function_body = function_definition.split("AS $function$", 1)[1].split(
        "$function$;", 1
    )[0]
    parse_sql(function_body)
