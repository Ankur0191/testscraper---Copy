-- Persist manual AI briefing runs so the UI can show live progress and recover after refresh.
create table if not exists public.competitor_briefing_runs (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  competitor_id uuid not null references public.competitors(id) on delete cascade,
  requested_by uuid references auth.users(id) on delete set null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed')),
  progress integer not null default 0
    check (progress >= 0 and progress <= 100),
  stage text not null default 'queued',
  message text not null default 'Waiting to start',
  error_message text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists competitor_briefing_runs_latest_idx
  on public.competitor_briefing_runs
  (organization_id, competitor_id, created_at desc);

create index if not exists competitor_briefing_runs_active_idx
  on public.competitor_briefing_runs
  (organization_id, competitor_id, status, created_at desc);

alter table public.competitor_briefing_runs enable row level security;
revoke all on table public.competitor_briefing_runs from anon, authenticated;
grant select on table public.competitor_briefing_runs to authenticated;
grant all on table public.competitor_briefing_runs to service_role;

drop policy if exists competitor_briefing_runs_read on public.competitor_briefing_runs;
create policy competitor_briefing_runs_read
  on public.competitor_briefing_runs
  for select to authenticated
  using (
    public.has_org_pillar_access(organization_id, 'news', 'read')
    and public.has_org_pillar_access(organization_id, 'linkedin', 'read')
  );

comment on table public.competitor_briefing_runs is
  'Manual AI briefing generation attempts, with durable progress for the RivalMap briefing UI.';
