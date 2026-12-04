"""Static contract checks for the additive RivalMap RAG foundation migration.

These checks do not replace applying the migration to a disposable PostgreSQL
instance. They guard security and tenant-scoping invariants while the migration
is staged for database validation.
"""
from pathlib import Path

MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "migrations"
    / "005_rag_foundation.sql"
)
SQL = MIGRATION.read_text(encoding="utf-8")
SQL_LOWER = SQL.lower()


def test_migration_is_transactional_and_additive():
    assert SQL_LOWER.lstrip().startswith("--")
    assert "begin;" in SQL_LOWER
    assert SQL_LOWER.rstrip().endswith("commit;")
    assert "drop table" not in SQL_LOWER
    assert "truncate table" not in SQL_LOWER
    assert "delete from public." not in SQL_LOWER


def test_private_schema_and_service_role_only_grants():
    assert "create schema if not exists ai" in SQL_LOWER
    assert "revoke all on schema ai from public, anon, authenticated" in SQL_LOWER
    assert "grant usage on schema ai to service_role" in SQL_LOWER
    assert "revoke all privileges on all tables in schema ai from public, anon, authenticated" in SQL_LOWER
    assert "grant select, insert, update, delete on all tables in schema ai to service_role" in SQL_LOWER


def test_rag_document_competitor_is_tenant_scoped():
    assert "competitors_org_id_id_rag_uq" in SQL_LOWER
    assert "rag_documents_competitor_tenant_fk" in SQL_LOWER
    assert "references public.competitors (organization_id, id)" in SQL_LOWER
    assert "on delete set null (competitor_id)" in SQL_LOWER


def test_vector_and_hybrid_search_contract():
    assert "create extension if not exists vector with schema extensions" in SQL_LOWER
    assert "extensions.vector(1536)" in SQL_LOWER
    assert "using hnsw (embedding extensions.vector_cosine_ops)" in SQL_LOWER
    assert "create or replace function public.rag_hybrid_search" in SQL_LOWER
    assert "  competitor_id uuid,\n  title text," in SQL_LOWER
    assert "    e.competitor_id,\n    e.title," in SQL_LOWER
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
    section = SQL_LOWER.split(
        "create table if not exists ai.document_pillars", 1
    )[1].split(");", 1)[0]
    for slug in pillar_slugs:
        assert f"'{slug}'" in section


def test_every_ai_table_has_rls_and_tenant_columns():
    tables = (
        "rag_documents",
        "document_pillars",
        "rag_chunks",
        "embedding_jobs",
        "conversations",
        "messages",
        "message_citations",
    )
    for table in tables:
        assert f"alter table ai.{table} enable row level security" in SQL_LOWER
        start = SQL_LOWER.index(f"create table if not exists ai.{table}")
        end = SQL_LOWER.index(chr(10) + ");", start)
        definition = SQL_LOWER[start:end]
        assert "organization_id" in definition, f"Missing tenant key: {table}"


def test_composite_citation_fks_preserve_tenant_id():
    assert "on delete set null (chunk_id)" in SQL_LOWER
    assert "on delete set null (document_id)" in SQL_LOWER
    assert "message_citations_chunk_tenant_fk" in SQL_LOWER
    assert "message_citations_document_tenant_fk" in SQL_LOWER


def test_hybrid_search_filters_by_tenant_before_ranking():
    function_definition = SQL_LOWER.split(
        "create or replace function public.rag_hybrid_search", 1
    )[1]
    eligible_cte = function_definition.split("semantic_ranked as", 1)[0]
    assert "where c.organization_id = p_organization_id" in eligible_cte
    assert "d.is_active = true" in eligible_cte
    assert "p_pillar_slugs" in eligible_cte
    assert "p_competitor_ids" in eligible_cte


def test_local_dev_bootstrap_parses_with_postgres_parser():
    from pglast import parse_sql

    local_bootstrap = (
        Path(__file__).resolve().parent
        / "fixtures"
        / "rag_local_dev_bootstrap.sql"
    )
    parse_sql(local_bootstrap.read_text(encoding="utf-8"))


def test_migration_and_hybrid_sql_parse_with_postgres_parser():
    from pglast import parse_sql

    # Parse the complete DDL migration with PostgreSQL's SQL grammar.
    parse_sql(SQL)

    # Extract and parse the SQL-language RPC body separately because its text
    # is stored as a dollar-quoted string inside CREATE FUNCTION.
    function_definition = SQL.split(
        "CREATE OR REPLACE FUNCTION public.rag_hybrid_search", 1
    )[1]
    function_body = function_definition.split("AS $function$", 1)[1].split(
        "$function$;", 1
    )[0]
    parse_sql(function_body)

STORAGE_MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "migrations"
    / "006_rag_storage_profile_exact_scan.sql"
)
STORAGE_SQL = STORAGE_MIGRATION.read_text(encoding="utf-8")
STORAGE_SQL_LOWER = STORAGE_SQL.lower()


def test_storage_profile_only_drops_hnsw_index_and_keeps_vectors():
    assert STORAGE_SQL_LOWER.lstrip().startswith("--")
    assert "begin;" in STORAGE_SQL_LOWER
    assert STORAGE_SQL_LOWER.rstrip().endswith("commit;")
    assert "drop index if exists ai.rag_chunks_embedding_hnsw_idx" in STORAGE_SQL_LOWER
    assert "drop table" not in STORAGE_SQL_LOWER
    assert "delete from" not in STORAGE_SQL_LOWER
    assert "truncate" not in STORAGE_SQL_LOWER
    assert "drop column" not in STORAGE_SQL_LOWER


def test_storage_migration_parses_with_postgres_parser():
    from pglast import parse_sql

    parse_sql(STORAGE_SQL)
