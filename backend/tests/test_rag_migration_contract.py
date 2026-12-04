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
        match = re.search(
            rf"create table if not exists ai\.{table}\s*\((.*?)\n\);",
            SQL_LOWER,
            flags=re.S,
        )
        assert match, f"Missing table definition: {table}"
        assert "organization_id" in match.group(1), f"Missing tenant key: {table}"


def test_composite_citation_fk_preserves_tenant_id():
    assert "on delete set null (chunk_id)" in SQL_LOWER
    assert "on delete set null (document_id)" in SQL_LOWER
    assert "message_citations_chunk_tenant_fk" in SQL_LOWER


def test_hybrid_search_filters_by_tenant_before_ranking():
    function_body = SQL_LOWER.split("create or replace function public.rag_hybrid_search", 1)[1]
    eligible_cte = function_body.split("semantic_ranked as", 1)[0]
    assert "where c.organization_id = p_organization_id" in eligible_cte
    assert "d.is_active = true" in eligible_cte
    assert "p_pillar_slugs" in eligible_cte
    assert "p_competitor_ids" in eligible_cte


def test_migration_and_hybrid_sql_parse_with_postgres_parser():
    from pglast import parse_sql

    # Parse the complete DDL migration with PostgreSQL's SQL grammar.
    parse_sql(SQL)

    # CREATE FUNCTION stores LANGUAGE SQL bodies as strings in the outer DDL;
    # parse the retrieval query separately so operator/CTE syntax is checked too.
    match = re.search(
        r"CREATE OR REPLACE FUNCTION public\\.rag_hybrid_search\\([\\s\\S]*?AS \\$function\\$(.*?)\\$function\\$;",
        SQL,
        flags=re.IGNORECASE,
    )
    assert match, "Could not locate rag_hybrid_search SQL body"
    parse_sql(match.group(1))
