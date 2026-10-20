-- ============================================================
-- Phase 1 — Database Migrations
-- RivalMap Production Architecture
--
-- Run these statements in order in the Supabase SQL Editor.
-- All statements are idempotent (IF NOT EXISTS / ON CONFLICT).
-- ============================================================


-- ── 1. Fix organization_members SELECT RLS policy ─────────────────────────────
-- The old policy only returned the caller's own row.
-- This fix allows all org members to see each other's rows.

DROP POLICY IF EXISTS "Members can view their own memberships" ON public.organization_members;

CREATE POLICY "Members can view org memberships"
  ON public.organization_members FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id
      FROM public.organization_members
      WHERE user_id = auth.uid()
    )
  );


-- ── 2. Add subdomain + plan columns to organizations ──────────────────────────

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS subdomain             TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS plan                  TEXT DEFAULT 'starter',
  ADD COLUMN IF NOT EXISTS subscription_status   TEXT DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS max_members           INTEGER DEFAULT 50,
  ADD COLUMN IF NOT EXISTS settings              JSONB DEFAULT '{}';

-- Backfill subdomain from slug for existing rows
UPDATE public.organizations
  SET subdomain = slug
  WHERE subdomain IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_subdomain
  ON public.organizations(subdomain);


-- ── 3. Performance indexes ────────────────────────────────────────────────────
-- Every RLS policy does a subquery on organization_members(user_id).
-- Without indexes, each row read becomes a sequential scan.

CREATE INDEX IF NOT EXISTS idx_org_members_user_id
  ON public.organization_members(user_id);

CREATE INDEX IF NOT EXISTS idx_org_members_org_id
  ON public.organization_members(organization_id);

CREATE INDEX IF NOT EXISTS idx_org_members_composite
  ON public.organization_members(organization_id, user_id);

CREATE INDEX IF NOT EXISTS idx_competitors_org_id
  ON public.competitors(organization_id);

CREATE INDEX IF NOT EXISTS idx_gov_board_members_org_comp
  ON public.governance_board_members(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_gov_executives_org_comp
  ON public.governance_executives(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_gov_shareholders_org_comp
  ON public.governance_shareholders(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_news_items_org_comp
  ON public.news_items(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_intelligence_sources_org_comp
  ON public.intelligence_sources(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_tasks_org_comp
  ON public.tasks(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_comments_org_comp
  ON public.comments(organization_id, competitor_id);

CREATE INDEX IF NOT EXISTS idx_messages_org_comp
  ON public.messages(organization_id, competitor_id);


-- ── 4. Natural key UNIQUE constraints for upserts ────────────────────────────
-- Required by the persistence layer (upsert on_conflict columns).
-- governance_board_members
ALTER TABLE public.governance_board_members
  DROP CONSTRAINT IF EXISTS uq_gov_board_org_comp_name;
ALTER TABLE public.governance_board_members
  ADD CONSTRAINT uq_gov_board_org_comp_name
  UNIQUE (organization_id, competitor_id, name);

-- governance_executives
ALTER TABLE public.governance_executives
  DROP CONSTRAINT IF EXISTS uq_gov_exec_org_comp_name;
ALTER TABLE public.governance_executives
  ADD CONSTRAINT uq_gov_exec_org_comp_name
  UNIQUE (organization_id, competitor_id, name);

-- governance_shareholders
ALTER TABLE public.governance_shareholders
  DROP CONSTRAINT IF EXISTS uq_gov_share_org_comp_name;
ALTER TABLE public.governance_shareholders
  ADD CONSTRAINT uq_gov_share_org_comp_name
  UNIQUE (organization_id, competitor_id, name);

-- news_items (URL-keyed)
ALTER TABLE public.news_items
  DROP CONSTRAINT IF EXISTS uq_news_org_comp_url;
ALTER TABLE public.news_items
  ADD CONSTRAINT uq_news_org_comp_url
  UNIQUE (organization_id, competitor_id, url);

-- intelligence_sources (URL-keyed)
ALTER TABLE public.intelligence_sources
  DROP CONSTRAINT IF EXISTS uq_intel_sources_org_comp_url;
ALTER TABLE public.intelligence_sources
  ADD CONSTRAINT uq_intel_sources_org_comp_url
  UNIQUE (organization_id, competitor_id, url);


-- ── 5. DELETE policies for data tables ───────────────────────────────────────
-- Only owner/admin role can delete. member/viewer cannot.

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'competitors', 'tasks', 'comments', 'messages',
    'governance_board_members', 'governance_executives',
    'governance_shareholders', 'news_items', 'intelligence_sources'
  ]
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS "Admins can delete" ON public.%I;
       CREATE POLICY "Admins can delete" ON public.%I FOR DELETE
       USING (
         organization_id IN (
           SELECT organization_id FROM public.organization_members
           WHERE user_id = auth.uid() AND role IN (''owner'', ''admin'')
         )
       );',
      tbl, tbl
    );
  END LOOP;
END $$;


-- ── 6. data_source_state table (for scheduler) ───────────────────────────────

CREATE TABLE IF NOT EXISTS public.data_source_state (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id  UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id    UUID NOT NULL REFERENCES public.competitors(id) ON DELETE CASCADE,
  source_type      TEXT NOT NULL,
  crawl_status     TEXT NOT NULL DEFAULT 'idle'
                     CHECK (crawl_status IN ('idle','running','done','failed')),
  last_crawled_at  TIMESTAMPTZ,
  next_crawl_at    TIMESTAMPTZ DEFAULT NOW(),
  error_message    TEXT,
  worker_id        TEXT,
  claimed_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (competitor_id, source_type)
);

ALTER TABLE public.data_source_state ENABLE ROW LEVEL SECURITY;

-- Only the backend service role reads/writes this table.
-- No client policies — service role bypasses RLS.
CREATE INDEX IF NOT EXISTS idx_data_source_state_due
  ON public.data_source_state(next_crawl_at)
  WHERE crawl_status IN ('idle', 'done', 'failed');


-- ── 7. claim_due_job() RPC for the scheduler ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.claim_due_job(
  p_worker_id TEXT,
  p_now       TIMESTAMPTZ DEFAULT NOW()
)
RETURNS SETOF public.data_source_state
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.data_source_state
  SET
    crawl_status = 'running',
    worker_id    = p_worker_id,
    claimed_at   = p_now,
    updated_at   = p_now
  WHERE id = (
    SELECT id
    FROM public.data_source_state
    WHERE crawl_status IN ('idle', 'done', 'failed')
      AND next_crawl_at <= p_now
    ORDER BY next_crawl_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED
  )
  RETURNING *;
END;
$$;


-- ── 8. Verify ─────────────────────────────────────────────────────────────────
-- Run these SELECTs after applying to confirm success:

-- SELECT id, name, slug, subdomain FROM organizations LIMIT 5;
-- SELECT * FROM data_source_state LIMIT 1;
-- SELECT proname FROM pg_proc WHERE proname = 'claim_due_job';
