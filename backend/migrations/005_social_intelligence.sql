-- RivalMap Social Intelligence (X-first)
-- Apply only to the TICRivalmap Supabase project after reviewing this migration.
-- API collection is server-side; authenticated app users receive SELECT-only access
-- scoped to organizations where they are members.

create table if not exists public.social_profiles (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations(id) on delete cascade,
    competitor_id uuid not null references public.competitors(id) on delete cascade,
    platform text not null check (platform in ('x','linkedin','instagram','facebook','youtube','threads','tiktok','other')),
    handle text not null,
    profile_url text not null,
    account_scope text not null default 'global',
    verification_status text not null default 'candidate'
        check (verification_status in ('official_link_verified','profile_exists','candidate','not_found','regional_only','access_limited','not_confirmed')),
    verification_source_url text,
    verification_notes text,
    x_user_id text,
    is_enabled boolean not null default false,
    profile_metadata jsonb not null default '{}'::jsonb,
    last_verified_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (organization_id, competitor_id, platform, handle)
);

create index if not exists social_profiles_org_comp_idx
    on public.social_profiles (organization_id, competitor_id, platform);
create index if not exists social_profiles_x_enabled_idx
    on public.social_profiles (platform, is_enabled)
    where platform = 'x' and is_enabled = true;

create table if not exists public.social_posts (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations(id) on delete cascade,
    competitor_id uuid not null references public.competitors(id) on delete cascade,
    platform text not null check (platform in ('x','linkedin','instagram','facebook','youtube','threads','tiktok','other')),
    external_id text not null,
    author_id text,
    author_username text,
    post_url text not null,
    post_text text not null,
    published_at timestamptz,
    collected_at timestamptz not null default now(),
    language text,
    public_metrics jsonb not null default '{}'::jsonb,
    source_kind text not null default 'profile_timeline'
        check (source_kind in ('profile_timeline','public_mention_search','manual')),
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    unique (organization_id, competitor_id, platform, external_id)
);

create index if not exists social_posts_org_comp_published_idx
    on public.social_posts (organization_id, competitor_id, published_at desc);
create index if not exists social_posts_platform_collected_idx
    on public.social_posts (platform, collected_at desc);

create table if not exists public.social_collection_runs (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations(id) on delete cascade,
    competitor_id uuid references public.competitors(id) on delete set null,
    platform text not null default 'x',
    mode text not null check (mode in ('profile_timeline','public_mention_search','verify_profiles','mixed')),
    status text not null default 'running'
        check (status in ('running','succeeded','partial','failed','dry_run')),
    requested_limit integer not null default 0 check (requested_limit >= 0),
    posts_fetched integer not null default 0 check (posts_fetched >= 0),
    posts_upserted integer not null default 0 check (posts_upserted >= 0),
    profiles_checked integer not null default 0 check (profiles_checked >= 0),
    estimated_cost_usd numeric(10,4) not null default 0 check (estimated_cost_usd >= 0),
    actual_cost_usd numeric(10,4),
    query_text text,
    error_message text,
    config jsonb not null default '{}'::jsonb,
    started_at timestamptz not null default now(),
    completed_at timestamptz,
    created_at timestamptz not null default now()
);

create index if not exists social_collection_runs_org_started_idx
    on public.social_collection_runs (organization_id, started_at desc);
create index if not exists social_collection_runs_status_idx
    on public.social_collection_runs (status, started_at desc);

alter table public.social_profiles enable row level security;
alter table public.social_posts enable row level security;
alter table public.social_collection_runs enable row level security;

drop policy if exists social_profiles_select_org_members on public.social_profiles;
create policy social_profiles_select_org_members
    on public.social_profiles for select to authenticated
    using (exists (
        select 1 from public.organization_members om
        where om.organization_id = social_profiles.organization_id
          and om.user_id = (select auth.uid())
    ));

drop policy if exists social_posts_select_org_members on public.social_posts;
create policy social_posts_select_org_members
    on public.social_posts for select to authenticated
    using (exists (
        select 1 from public.organization_members om
        where om.organization_id = social_posts.organization_id
          and om.user_id = (select auth.uid())
    ));

drop policy if exists social_collection_runs_select_org_members on public.social_collection_runs;
create policy social_collection_runs_select_org_members
    on public.social_collection_runs for select to authenticated
    using (exists (
        select 1 from public.organization_members om
        where om.organization_id = social_collection_runs.organization_id
          and om.user_id = (select auth.uid())
    ));

revoke all on public.social_profiles from anon, authenticated;
revoke all on public.social_posts from anon, authenticated;
revoke all on public.social_collection_runs from anon, authenticated;
grant select on public.social_profiles to authenticated;
grant select on public.social_posts to authenticated;
grant select on public.social_collection_runs to authenticated;
grant all on public.social_profiles to service_role;
grant all on public.social_posts to service_role;
grant all on public.social_collection_runs to service_role;
