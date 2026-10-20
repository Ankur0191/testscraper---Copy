-- ═══════════════════════════════════════════════════════════════════════════
-- RivalMap — Supabase Schema + Seed Data
-- Project: aryztdrywvkbqyjvjqqz.supabase.co
-- Generated: August 2026
--
-- Run order:
--   1. schema.sql  ← this file (creates tables + RLS + policies)
--   2. seed.sql    ← companion file (inserts data)
--
-- To run:
--   Supabase Dashboard → SQL Editor → paste & run each section
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- EXTENSIONS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- for text search

-- ─────────────────────────────────────────────────────────────────────────────
-- PROFILES
-- Mirrors auth.users — created automatically on first sign-in via trigger.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- ORGANIZATIONS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.organizations (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their organization"
  ON public.organizations FOR SELECT
  USING (id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- ORGANIZATION MEMBERS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.organization_members (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role            TEXT NOT NULL DEFAULT 'member'
                    CHECK (role IN ('owner','admin','member','viewer')),
  joined_at       TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(organization_id, user_id)
);

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their own memberships"
  ON public.organization_members FOR SELECT USING (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────────
-- COMPETITORS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.competitors (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL,
  domain          TEXT NOT NULL,
  description     TEXT,
  website         TEXT,
  is_primary      BOOLEAN DEFAULT FALSE,
  is_tracked      BOOLEAN DEFAULT TRUE,
  status          TEXT DEFAULT 'tracked'
                    CHECK (status IN ('tracked','recently-added','paused')),
  revenue         TEXT,
  revenue_raw     NUMERIC,
  employees       TEXT,
  employees_raw   INTEGER,
  growth          TEXT,
  growth_raw      NUMERIC,
  core_business   TEXT[] DEFAULT '{}',
  key_markets     TEXT[] DEFAULT '{}',
  scraping_urls   JSONB DEFAULT '{}',
  added_at        DATE,
  created_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(organization_id, slug)
);

ALTER TABLE public.competitors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view competitors"
  ON public.competitors FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org admins can insert competitors"
  ON public.competitors FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin')
  ));
CREATE POLICY "Org admins can update competitors"
  ON public.competitors FOR UPDATE
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin')
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- INTELLIGENCE SOURCES
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.intelligence_sources (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  url                 TEXT,
  type                TEXT NOT NULL DEFAULT 'company_website'
                        CHECK (type IN ('annual_report','company_website','press_release','regulatory','news','linkedin','demo')),
  published_at        TEXT,
  extracted_evidence  TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.intelligence_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view sources"
  ON public.intelligence_sources FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org admins can insert sources"
  ON public.intelligence_sources FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin','member')
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- GOVERNANCE — BOARD MEMBERS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.governance_board_members (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id            UUID NOT NULL REFERENCES public.competitors(id) ON DELETE CASCADE,
  name                     TEXT NOT NULL,
  role                     TEXT NOT NULL,
  sub_role                 TEXT,
  since                    TEXT,
  nationality              TEXT,
  profile_url              TEXT,
  highlight_importance     TEXT,
  highlight_signal_type    TEXT,
  highlight_reason         TEXT,
  source_id                UUID REFERENCES public.intelligence_sources(id),
  created_at               TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at               TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.governance_board_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view board members"
  ON public.governance_board_members FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can insert board members"
  ON public.governance_board_members FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin','member')
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- GOVERNANCE — EXECUTIVES
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.governance_executives (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id   UUID NOT NULL REFERENCES public.competitors(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL,
  sub_role        TEXT,
  since           TEXT,
  profile_url     TEXT,
  source_id       UUID REFERENCES public.intelligence_sources(id),
  created_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.governance_executives ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view executives"
  ON public.governance_executives FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can insert executives"
  ON public.governance_executives FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin','member')
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- GOVERNANCE — SHAREHOLDERS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.governance_shareholders (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id       UUID NOT NULL REFERENCES public.competitors(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  percentage          NUMERIC(6,3) NOT NULL,
  previous_percentage NUMERIC(6,3),
  as_of_date          TEXT,
  source_id           UUID REFERENCES public.intelligence_sources(id),
  created_at          TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at          TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.governance_shareholders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view shareholders"
  ON public.governance_shareholders FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can insert shareholders"
  ON public.governance_shareholders FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin','member')
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- NEWS ITEMS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.news_items (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id   UUID NOT NULL REFERENCES public.competitors(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  summary         TEXT,
  url             TEXT,
  published_at    TEXT,
  category        TEXT,
  source_id       UUID REFERENCES public.intelligence_sources(id),
  created_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.news_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view news"
  ON public.news_items FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- TASKS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.tasks (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id   UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id     UUID REFERENCES public.competitors(id),
  competitor_name   TEXT,
  section_type      TEXT,
  intelligence_id   UUID,
  assigned_to_id    UUID REFERENCES public.profiles(id),
  assigned_to_name  TEXT,
  title             TEXT NOT NULL,
  description       TEXT,
  priority          TEXT DEFAULT 'medium'
                      CHECK (priority IN ('low','medium','high')),
  status            TEXT DEFAULT 'open'
                      CHECK (status IN ('open','in_progress','done','cancelled')),
  due_date          DATE,
  created_at        TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at        TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view tasks"
  ON public.tasks FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can insert tasks"
  ON public.tasks FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can update tasks"
  ON public.tasks FOR UPDATE
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- COMMENTS
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.comments (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id       UUID REFERENCES public.competitors(id),
  section_type        TEXT,
  item_id             TEXT,
  parent_comment_id   UUID REFERENCES public.comments(id),
  author_id           UUID NOT NULL REFERENCES public.profiles(id),
  author_name         TEXT NOT NULL,
  author_initials     TEXT NOT NULL,
  content             TEXT NOT NULL,
  resolved            BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view comments"
  ON public.comments FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can insert comments"
  ON public.comments FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Authors can update own comments"
  ON public.comments FOR UPDATE
  USING (author_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────────
-- MESSAGES (section chat)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  competitor_id   UUID REFERENCES public.competitors(id),
  section_type    TEXT,
  author_id       UUID NOT NULL REFERENCES public.profiles(id),
  author_name     TEXT NOT NULL,
  author_initials TEXT NOT NULL,
  content         TEXT NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org members can view messages"
  ON public.messages FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));
CREATE POLICY "Org members can insert messages"
  ON public.messages FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- UPDATED_AT TRIGGER (reusable)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

CREATE TRIGGER set_competitors_updated_at
  BEFORE UPDATE ON public.competitors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_board_updated_at
  BEFORE UPDATE ON public.governance_board_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_exec_updated_at
  BEFORE UPDATE ON public.governance_executives
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_shareholders_updated_at
  BEFORE UPDATE ON public.governance_shareholders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ═══════════════════════════════════════════════════════════════════════════
-- SEED DATA — Bureau Veritas Organization + Competitors + Real Governance
-- ═══════════════════════════════════════════════════════════════════════════

-- Step 1: Create the organization
INSERT INTO public.organizations (id, name, slug) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Bureau Veritas', 'bureau-veritas')
ON CONFLICT (slug) DO NOTHING;

-- Step 2: Competitors
-- Note: Replace organization_id FK below if your org gets a different UUID.
-- Using fixed UUIDs so seed is idempotent.

INSERT INTO public.competitors
  (id, organization_id, name, slug, domain, description, is_primary, is_tracked, status, revenue, revenue_raw, employees, employees_raw, core_business, key_markets, added_at)
VALUES
  -- Bureau Veritas (primary)
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
   'Bureau Veritas', 'bureau-veritas', 'bureauveritas.com',
   'World leader in Testing, Inspection and Certification (TIC) services',
   TRUE, TRUE, 'tracked', '€6.3B', 6300000000, '83,000+', 83000,
   ARRAY['Testing','Inspection','Certification','Advisory'], ARRAY['Global'], '2024-01-01'),

  -- SGS
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
   'SGS', 'sgs', 'sgs.com',
   'World''s leading inspection, verification, testing and certification company',
   FALSE, TRUE, 'tracked', 'CHF 6.9B', 6900000000, '99,000+', 99000,
   ARRAY['Inspection','Verification','Testing','Certification'], ARRAY['Global'], '2024-01-01'),

  -- Intertek
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001',
   'Intertek', 'intertek', 'intertek.com',
   'Total Quality Assurance provider to industries worldwide',
   FALSE, TRUE, 'tracked', '£3.4B', 3400000000, '44,000+', 44000,
   ARRAY['Testing','Inspection','Certification','Assurance'], ARRAY['Global'], '2024-01-01'),

  -- Applus+
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001',
   'Applus+', 'applus', 'applus.com',
   'Global leader in testing, inspection and certification services',
   FALSE, TRUE, 'tracked', '€2.0B', 2000000000, '27,000+', 27000,
   ARRAY['Testing','Inspection','Certification'], ARRAY['Europe','Americas','APAC'], '2024-01-01'),

  -- Dekra
  ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001',
   'Dekra', 'dekra', 'dekra.com',
   'International expert organization for safety on roads, at work, and at home',
   FALSE, TRUE, 'tracked', '€4.1B', 4100000000, '49,000+', 49000,
   ARRAY['Inspection','Testing','Certification','Automotive'], ARRAY['Europe','Americas'], '2024-01-01'),

  -- TÜV Rheinland
  ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000001',
   'TÜV Rheinland', 'tuv-rheinland', 'tuv.com',
   'Global testing service provider with 150+ years of engineering expertise',
   FALSE, TRUE, 'tracked', '€2.5B', 2500000000, '21,000+', 21000,
   ARRAY['Testing','Inspection','Certification','Safety'], ARRAY['Europe','Americas','Asia'], '2024-01-01'),

  -- TÜV SÜD
  ('10000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000001',
   'TÜV SÜD', 'tuv-sud', 'tuvsud.com',
   'Premium quality, safety and sustainability solutions provider',
   FALSE, TRUE, 'tracked', '€2.8B', 2800000000, '26,000+', 26000,
   ARRAY['Testing','Inspection','Certification','Advisory'], ARRAY['Europe','Americas','Asia'], '2024-01-01')

ON CONFLICT (organization_id, slug) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- INTELLIGENCE SOURCES — SGS Governance
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.intelligence_sources
  (id, organization_id, title, url, type, published_at)
VALUES
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
   'SGS Board of Directors', 'https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors',
   'company_website', '2026'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
   'SGS Executive Committee', 'https://www.sgs.com/en-in/our-company/about-sgs/executive-committee',
   'company_website', '2026'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001',
   'SGS Significant Shareholders', 'https://www.sgs.com/en-in/investors/governance/significant-shareholders',
   'company_website', '2026'),
  -- Intertek
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001',
   'Intertek Board of Directors', 'https://www.intertek.com/investors/board/',
   'company_website', '2026'),
  ('20000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001',
   'Intertek Executive Committee', 'https://www.intertek.com/about/executive-committee/',
   'company_website', '2026'),
  -- Applus+
  ('20000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000001',
   'Applus+ Group Management', 'https://www.applus.com/global/en/about-us/group-management',
   'company_website', '2026'),
  ('20000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000001',
   'Applus+ Executive Leadership', 'https://theorg.com/org/applus/teams/executive-leadership',
   'company_website', '2026')
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- SGS BOARD MEMBERS
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.governance_board_members
  (organization_id, competitor_id, name, role, sub_role, profile_url, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Gilbert Ghostine', 'Chair of the Board', 'Non-executive',
   'https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#gilbert-ghostine',
   '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Géraldine Picaud', 'Board Member / CEO', 'Executive',
   'https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#géraldine-picaud',
   '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Sami Atiya', 'Board Member', 'Independent', NULL, '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Phyllis Ka Yan Cheung', 'Board Member', 'Independent', NULL, '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Ian Gallienne', 'Board Member', 'Non-executive', NULL, '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Tobias Hartmann', 'Board Member', 'Independent', NULL, '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Patrick Kron', 'Board Member', 'Independent', NULL, '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Kory Sorenson', 'Board Member', 'Independent', NULL, '20000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Janet Vergis', 'Board Member', 'Independent', NULL, '20000000-0000-0000-0000-000000000001');

-- ─────────────────────────────────────────────────────────────────────────────
-- SGS EXECUTIVES
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.governance_executives
  (organization_id, competitor_id, name, role, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Géraldine Picaud',    'Chief Executive Officer',                               '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Marta Vlatchkova',    'Chief Financial Officer',                               '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Martin Oesch',        'Chief Legal Officer',                                   '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'David Plaza',         'Chief Information Officer',                             '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'James Roberts',       'Chief People Officer',                                  '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Teymur Abasov',       'Head of Eastern Europe, Middle East & Africa',          '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Steven Du',           'Head of Asia Pacific',                                  '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Derick Govender',     'Head of North America',                                 '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Damien Rousseau',     'Head of Business Assurance',                            '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Rafael Navazo',       'Head of Latin America',                                 '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Malcolm Reid',        'Head of Europe',                                        '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Egidijus Jokubauskas', 'Head of Industries & Environment and Natural Resources', '20000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Fred Yang',           'Head of Connectivity & Products',                       '20000000-0000-0000-0000-000000000002');

-- ─────────────────────────────────────────────────────────────────────────────
-- SGS SHAREHOLDERS
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.governance_shareholders
  (organization_id, competitor_id, name, percentage, as_of_date, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Groupe Bruxelles Lambert (GBL)', 14.34, '31 December 2025', '20000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'UBS Fund Management (Switzerland) AG', 6.32, '31 December 2025', '20000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'BlackRock Inc.', 5.21, '31 December 2025', '20000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
   'Swisscanto Fondsleitung AG', 3.01, '31 December 2025', '20000000-0000-0000-0000-000000000003');

-- ─────────────────────────────────────────────────────────────────────────────
-- INTERTEK BOARD MEMBERS
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.governance_board_members
  (organization_id, competitor_id, name, role, sub_role, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Steve Mogford',        'Chairman',                                      'Non-executive', '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Hilde Merete Aasheim', 'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Graham Allan',         'Senior Independent Non-Executive Director',     'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Robin Freestone',      'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Tamara Ingram',        'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Jez Maiden',           'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Kawal Preet',          'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Apurvi Sheth',         'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Jean-Michel Valette',  'Non-Executive Director',                        'Independent',   '20000000-0000-0000-0000-000000000004');

-- ─────────────────────────────────────────────────────────────────────────────
-- INTERTEK EXECUTIVES
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.governance_executives
  (organization_id, competitor_id, name, role, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'André Lacroix',    'Chief Executive Officer',                                             '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Laura Crespi',     'Chief Financial Officer',                                             '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Bertrand Mallet',  'Chief Commercial Officer',                                            '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Todd Andrews',     'Group General Counsel and Head of Risk and Compliance',               '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Sandeep Das',      'CEO Pacific and President Global Softlines and Hardlines',            '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Colm Deasy',       'CEO Asia',                                                            '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Ayush Dhital',     'EVP Europe, Middle East and Africa',                                  '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'John Fowler',      'Senior Vice President Minerals and E&P',                              '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Ian Galloway',     'Executive Vice President, World of Energy',                           '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Tony George',      'Executive Vice President, Human Resources',                           '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Marie Giannini',   'VP Group Corporate Communications and Head of Sustainability',        '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Ajay Kapoor',      'Regional Managing Director Indian Ocean',                             '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Ali Knapp',        'Vice President People Assurance',                                     '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Saranpal Rai',     'President Electrical, Connected World & Transportation Technologies',  '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Katherine Ramsden', 'VP Group Head of Quality and Safety Assurance',                      '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Mark Thomas',      'EVP Assurance, Sustainability, AgriWorld, GTS and Food',              '20000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Carlos Velasco',   'President Latin America and Global Building and Construction',         '20000000-0000-0000-0000-000000000005');

-- ─────────────────────────────────────────────────────────────────────────────
-- APPLUS+ MANAGEMENT / EXECUTIVES
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.governance_board_members
  (organization_id, competitor_id, name, role, sub_role, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Mike Smith',                 'Executive Chairman',                'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Richard Bartlett',           'Chief Executive Officer',           'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Fernando Ballester',         'Chief Financial Officer',           'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'José Delfín Pérez',          'SVP Human Resources',               'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Anna Diaz',                  'Chief Compliance Officer',          'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Eva Argilés',                'General Counsel',                   'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Andrew Malley',              'SVP HSSEQ',                         'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Graham Thompsett',           'SVP Performance and Marketing',     'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Fernando Vallejo',           'Global CIO / SVP Technology',       'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Cristina Baschwitz García',  'SVP Corporate Development',         'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Leah McGimpsey',             'EVP Environmental Services Division','Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Aitor Retes',                'CEO of Automotive Division',        'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Josep-Maria Farran',         'CEO of IDIADA Division',            'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Mauricio Úbeda Soriano',     'EVP Laboratories Division',         'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Ildefonso Boto López',       'EVP Energy & Industry Division',    'Executive', '20000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Carey Boethel',              'CEO of Applus+ in North America',   'Executive', '20000000-0000-0000-0000-000000000006');

INSERT INTO public.governance_executives
  (organization_id, competitor_id, name, role, source_id)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Richard Bartlett',     'Chief Executive Officer',                    '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Mike Smith',           'Chairman',                                   '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Daniele Guerci',       'CEO Mediterranean East',                     '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Hans-Jürgen Schimpgen','Vice President',                             '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Mustapha Kerkouche',   'Executive Vice President',                   '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Christian Unger',      'Managing Director',                          '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Darren Ghazaleh',      'Managing Director',                          '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Alexandre Pereira',    'Managing Director',                          '20000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'Niels Lassner',        'Managing Director',                          '20000000-0000-0000-0000-000000000007');
