-- Persist precomputed, tenant-scoped competitor briefing snapshots.
-- Browser clients can only read snapshots when their workspace grants both
-- News and LinkedIn read access; only the backend service role writes them.

create table if not exists public.competitor_briefing_snapshots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  competitor_id uuid not null references public.competitors(id) on delete cascade,
  snapshot_date date not null default ((now() at time zone 'utc')::date),
  generated_at timestamptz not null default now(),
  model text not null,
  periods jsonb not null default '{}'::jsonb,
  source_counts jsonb not null default '{}'::jsonb,
  status text not null default 'ready'
    check (status in ('ready', 'limited_evidence', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint competitor_briefing_snapshots_daily_unique
    unique (organization_id, competitor_id, snapshot_date)
);

create index if not exists competitor_briefing_snapshots_latest_idx
  on public.competitor_briefing_snapshots
  (organization_id, competitor_id, snapshot_date desc);

alter table public.competitor_briefing_snapshots enable row level security;

revoke all on table public.competitor_briefing_snapshots from anon, authenticated;
grant select on table public.competitor_briefing_snapshots to authenticated;
grant all on table public.competitor_briefing_snapshots to service_role;

drop policy if exists competitor_briefing_snapshots_read on public.competitor_briefing_snapshots;
create policy competitor_briefing_snapshots_read
  on public.competitor_briefing_snapshots
  for select to authenticated
  using (
    public.has_org_pillar_access(organization_id, 'news', 'read')
    and public.has_org_pillar_access(organization_id, 'linkedin', 'read')
  );

comment on table public.competitor_briefing_snapshots is
  'Daily AI-prepared competitor briefing snapshots. Source evidence is precomputed server-side; authenticated clients are read-only.';
