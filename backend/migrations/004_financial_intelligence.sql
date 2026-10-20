-- ============================================================
-- RivalMap Financial Intelligence
-- Migration: 004_financial_intelligence.sql
-- ============================================================

BEGIN;

-- ============================================================
-- 1. FINANCIAL SOURCES
-- Stores the original documents/pages from which financial
-- facts are extracted.
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    source_type TEXT NOT NULL CHECK (
        source_type IN (
            'annual_report',
            'quarterly_results',
            'half_year_results',
            'regulatory_filing',
            'investor_presentation',
            'earnings_release',
            'company_financial_page',
            'press_release',
            'other'
        )
    ),

    title TEXT NOT NULL,
    url TEXT NOT NULL,

    publisher TEXT,
    document_date DATE,

    fiscal_year INTEGER,
    fiscal_period TEXT,

    published_at TIMESTAMPTZ,

    document_hash TEXT,

    reliability_score NUMERIC(4,3) DEFAULT 0.500
        CHECK (reliability_score >= 0 AND reliability_score <= 1),

    extraction_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        extraction_status IN (
            'pending',
            'processing',
            'completed',
            'failed',
            'partial'
        )
    ),

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (competitor_id, url)
);

CREATE INDEX IF NOT EXISTS idx_financial_sources_competitor
    ON financial_sources(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_sources_type
    ON financial_sources(source_type);

CREATE INDEX IF NOT EXISTS idx_financial_sources_fiscal_year
    ON financial_sources(fiscal_year);

CREATE INDEX IF NOT EXISTS idx_financial_sources_status
    ON financial_sources(extraction_status);


-- ============================================================
-- 2. FINANCIAL FACTS
-- Canonical normalized financial metrics.
--
-- Examples:
-- revenue
-- organic_growth
-- ebitda
-- ebit
-- net_income
-- operating_cash_flow
-- free_cash_flow
-- cash
-- total_debt
-- net_debt
-- capex
-- employees
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_facts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    source_id UUID REFERENCES financial_sources(id) ON DELETE SET NULL,

    metric_code TEXT NOT NULL,
    metric_name TEXT NOT NULL,

    value NUMERIC NOT NULL,

    unit TEXT NOT NULL DEFAULT 'currency',

    original_currency TEXT,

    original_value NUMERIC,

    original_value_text TEXT,

    normalized_value NUMERIC,
    normalized_currency TEXT,

    period_type TEXT NOT NULL CHECK (
        period_type IN (
            'annual',
            'quarterly',
            'half_year',
            'nine_month',
            'ttm',
            'point_in_time'
        )
    ),

    fiscal_year INTEGER,

    fiscal_period TEXT,

    period_start DATE,
    period_end DATE,

    segment_name TEXT,

    geographic_region TEXT,

    source_page INTEGER,

    source_section TEXT,

    extraction_method TEXT CHECK (
        extraction_method IN (
            'xbrl',
            'table_parser',
            'html_parser',
            'pdf_parser',
            'llm',
            'manual',
            'derived'
        )
    ),

    validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        validation_status IN (
            'pending',
            'validated',
            'warning',
            'rejected'
        )
    ),

    validation_score NUMERIC(4,3)
        CHECK (validation_score >= 0 AND validation_score <= 1),

    confidence_score NUMERIC(4,3)
        CHECK (confidence_score >= 0 AND confidence_score <= 1),

    is_reported BOOLEAN NOT NULL DEFAULT TRUE,

    calculation_formula TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_facts_competitor
    ON financial_facts(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_facts_metric
    ON financial_facts(metric_code);

CREATE INDEX IF NOT EXISTS idx_financial_facts_period
    ON financial_facts(period_type, fiscal_year, fiscal_period);

CREATE INDEX IF NOT EXISTS idx_financial_facts_source
    ON financial_facts(source_id);

CREATE INDEX IF NOT EXISTS idx_financial_facts_validation
    ON financial_facts(validation_status);

CREATE INDEX IF NOT EXISTS idx_financial_facts_segment
    ON financial_facts(segment_name);


-- ============================================================
-- 3. FINANCIAL SEGMENTS
-- Stores company-reported business/geographic segment data.
-- This lets RivalMap distinguish:
--
-- Group revenue
-- Testing
-- Inspection
-- Certification
-- Automotive
-- Energy & Industry
-- Laboratories
-- etc.
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_segments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    source_id UUID REFERENCES financial_sources(id) ON DELETE SET NULL,

    segment_name TEXT NOT NULL,

    segment_type TEXT NOT NULL CHECK (
        segment_type IN (
            'business',
            'geographic',
            'product',
            'market',
            'other'
        )
    ),

    comparable_tic_category TEXT,

    revenue NUMERIC,

    revenue_currency TEXT,

    revenue_growth NUMERIC,

    organic_growth NUMERIC,

    operating_profit NUMERIC,

    operating_margin NUMERIC,

    fiscal_year INTEGER,

    fiscal_period TEXT,

    period_type TEXT NOT NULL DEFAULT 'annual' CHECK (
        period_type IN (
            'annual',
            'quarterly',
            'half_year',
            'nine_month',
            'ttm'
        )
    ),

    source_page INTEGER,

    confidence_score NUMERIC(4,3)
        CHECK (confidence_score >= 0 AND confidence_score <= 1),

    validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        validation_status IN (
            'pending',
            'validated',
            'warning',
            'rejected'
        )
    ),

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_segments_competitor
    ON financial_segments(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_segments_year
    ON financial_segments(fiscal_year);

CREATE INDEX IF NOT EXISTS idx_financial_segments_category
    ON financial_segments(comparable_tic_category);


-- ============================================================
-- 4. FINANCIAL GUIDANCE
-- Management outlook and targets.
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_guidance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    source_id UUID REFERENCES financial_sources(id) ON DELETE SET NULL,

    metric_code TEXT NOT NULL,

    guidance_text TEXT,

    target_value NUMERIC,

    target_low NUMERIC,
    target_high NUMERIC,

    target_currency TEXT,

    target_unit TEXT,

    fiscal_year INTEGER,

    guidance_period TEXT,

    announced_at DATE,

    status TEXT NOT NULL DEFAULT 'active' CHECK (
        status IN (
            'active',
            'achieved',
            'missed',
            'withdrawn',
            'revised',
            'expired'
        )
    ),

    confidence_score NUMERIC(4,3)
        CHECK (confidence_score >= 0 AND confidence_score <= 1),

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_guidance_competitor
    ON financial_guidance(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_guidance_year
    ON financial_guidance(fiscal_year);

CREATE INDEX IF NOT EXISTS idx_financial_guidance_status
    ON financial_guidance(status);


-- ============================================================
-- 5. MANAGEMENT COMMENTARY
-- Extracted qualitative statements from management.
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_commentary (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    source_id UUID REFERENCES financial_sources(id) ON DELETE SET NULL,

    topic TEXT NOT NULL,

    subtopic TEXT,

    statement TEXT NOT NULL,

    sentiment TEXT CHECK (
        sentiment IN (
            'positive',
            'neutral',
            'negative',
            'mixed'
        )
    ),

    direction TEXT CHECK (
        direction IN (
            'improving',
            'stable',
            'deteriorating',
            'uncertain'
        )
    ),

    business_area TEXT,

    geographic_region TEXT,

    fiscal_year INTEGER,

    fiscal_period TEXT,

    source_page INTEGER,

    confidence_score NUMERIC(4,3)
        CHECK (confidence_score >= 0 AND confidence_score <= 1),

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_commentary_competitor
    ON financial_commentary(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_commentary_topic
    ON financial_commentary(topic);

CREATE INDEX IF NOT EXISTS idx_financial_commentary_year
    ON financial_commentary(fiscal_year);


-- ============================================================
-- 6. FINANCIAL SIGNALS
-- Derived intelligence generated from validated facts.
--
-- Example:
-- Revenue growth accelerating
-- Margin compression
-- Debt increasing rapidly
-- Organic growth weakening
-- Acquisition-led growth
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_signals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    signal_type TEXT NOT NULL,

    signal_title TEXT NOT NULL,

    signal_summary TEXT NOT NULL,

    signal_strength NUMERIC(4,3)
        CHECK (signal_strength >= 0 AND signal_strength <= 1),

    direction TEXT CHECK (
        direction IN (
            'positive',
            'negative',
            'neutral',
            'mixed'
        )
    ),

    severity TEXT CHECK (
        severity IN (
            'low',
            'medium',
            'high',
            'critical'
        )
    ),

    metric_code TEXT,

    period_type TEXT,

    fiscal_year INTEGER,

    fiscal_period TEXT,

    evidence JSONB NOT NULL DEFAULT '[]'::jsonb,

    calculation JSONB NOT NULL DEFAULT '{}'::jsonb,

    generated_by TEXT CHECK (
        generated_by IN (
            'rule_engine',
            'llm',
            'hybrid',
            'manual'
        )
    ),

    confidence_score NUMERIC(4,3)
        CHECK (confidence_score >= 0 AND confidence_score <= 1),

    status TEXT NOT NULL DEFAULT 'active' CHECK (
        status IN (
            'active',
            'resolved',
            'superseded'
        )
    ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_signals_competitor
    ON financial_signals(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_signals_type
    ON financial_signals(signal_type);

CREATE INDEX IF NOT EXISTS idx_financial_signals_year
    ON financial_signals(fiscal_year);

CREATE INDEX IF NOT EXISTS idx_financial_signals_status
    ON financial_signals(status);


-- ============================================================
-- 7. FINANCIAL EXTRACTION JOBS
-- Tracks asynchronous extraction work.
-- Useful for the scheduler / worker architecture.
-- ============================================================

CREATE TABLE IF NOT EXISTS financial_extraction_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    competitor_id UUID NOT NULL,

    source_id UUID REFERENCES financial_sources(id) ON DELETE CASCADE,

    job_type TEXT NOT NULL CHECK (
        job_type IN (
            'discover',
            'download',
            'extract',
            'normalize',
            'validate',
            'generate_signals'
        )
    ),

    status TEXT NOT NULL DEFAULT 'queued' CHECK (
        status IN (
            'queued',
            'running',
            'completed',
            'failed',
            'retrying'
        )
    ),

    attempt_count INTEGER NOT NULL DEFAULT 0,

    error_message TEXT,

    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    payload JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_jobs_status
    ON financial_extraction_jobs(status);

CREATE INDEX IF NOT EXISTS idx_financial_jobs_competitor
    ON financial_extraction_jobs(competitor_id);

CREATE INDEX IF NOT EXISTS idx_financial_jobs_source
    ON financial_extraction_jobs(source_id);


-- ============================================================
-- 8. UPDATE TIMESTAMP TRIGGER
-- ============================================================

CREATE OR REPLACE FUNCTION update_financial_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


DROP TRIGGER IF EXISTS trg_financial_sources_updated_at
    ON financial_sources;

CREATE TRIGGER trg_financial_sources_updated_at
BEFORE UPDATE ON financial_sources
FOR EACH ROW
EXECUTE FUNCTION update_financial_updated_at();


DROP TRIGGER IF EXISTS trg_financial_facts_updated_at
    ON financial_facts;

CREATE TRIGGER trg_financial_facts_updated_at
BEFORE UPDATE ON financial_facts
FOR EACH ROW
EXECUTE FUNCTION update_financial_updated_at();


DROP TRIGGER IF EXISTS trg_financial_segments_updated_at
    ON financial_segments;

CREATE TRIGGER trg_financial_segments_updated_at
BEFORE UPDATE ON financial_segments
FOR EACH ROW
EXECUTE FUNCTION update_financial_updated_at();


DROP TRIGGER IF EXISTS trg_financial_guidance_updated_at
    ON financial_guidance;

CREATE TRIGGER trg_financial_guidance_updated_at
BEFORE UPDATE ON financial_guidance
FOR EACH ROW
EXECUTE FUNCTION update_financial_updated_at();


DROP TRIGGER IF EXISTS trg_financial_signals_updated_at
    ON financial_signals;

CREATE TRIGGER trg_financial_signals_updated_at
BEFORE UPDATE ON financial_signals
FOR EACH ROW
EXECUTE FUNCTION update_financial_updated_at();


DROP TRIGGER IF EXISTS trg_financial_extraction_jobs_updated_at
    ON financial_extraction_jobs;

CREATE TRIGGER trg_financial_extraction_jobs_updated_at
BEFORE UPDATE ON financial_extraction_jobs
FOR EACH ROW
EXECUTE FUNCTION update_financial_updated_at();


-- ============================================================
-- 9. COMMENTS
-- ============================================================

COMMENT ON TABLE financial_sources IS
    'Primary source documents and webpages used by RivalMap Financial Intelligence.';

COMMENT ON TABLE financial_facts IS
    'Canonical validated financial facts extracted from source documents.';

COMMENT ON TABLE financial_segments IS
    'Company-reported business and geographic segment financials.';

COMMENT ON TABLE financial_guidance IS
    'Management financial guidance and outlook.';

COMMENT ON TABLE financial_commentary IS
    'Structured management commentary extracted from financial disclosures.';

COMMENT ON TABLE financial_signals IS
    'Derived financial intelligence generated from validated financial facts.';

COMMENT ON TABLE financial_extraction_jobs IS
    'Background financial intelligence extraction jobs.';


COMMIT;