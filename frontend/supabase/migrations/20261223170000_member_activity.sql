-- Apply in the TIC product project only. No browser or Control Plane grants.
begin;
create table public.rm_activity_segments (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid not null references public.organization_members(id) on delete cascade,
  session_id uuid not null,
  visit_id uuid not null,
  screen text not null check (length(screen) between 1 and 64),
  active_ms integer not null check (active_ms between 0 and 35000),
  actions jsonb not null check (jsonb_typeof(actions) = 'object' and pg_column_size(actions) <= 3000),
  recorded_at timestamptz not null default clock_timestamp()
);
alter table public.rm_activity_segments enable row level security;
revoke all on public.rm_activity_segments from public, anon, authenticated;
grant insert, select on public.rm_activity_segments to service_role;
create index rm_activity_org_time on public.rm_activity_segments(organization_id, recorded_at desc);
create index rm_activity_time on public.rm_activity_segments(recorded_at);

-- Aggregate each screen visit before PostgREST pagination. Count time once
-- even when a segment contains several different interactions.
create function public.rm_activity_visits(workspace uuid, since_at timestamptz, until_at timestamptz)
returns table(member_id uuid, session_id uuid, visit_id uuid, screen text,
              started_at timestamptz, last_at timestamptz, active_ms bigint, actions jsonb)
language sql stable security invoker set search_path = '' as $$
  with segments as materialized (
    select s.* from public.rm_activity_segments s
    where s.organization_id = workspace
      and s.recorded_at >= greatest(since_at, now() - interval '30 days')
      and s.recorded_at < until_at
  ), totals as (
    select s.member_id, s.session_id, s.visit_id, s.screen,
           min(s.recorded_at - s.active_ms * interval '1 millisecond') as started_at,
           max(s.recorded_at) as last_at, sum(s.active_ms) as active_ms
    from segments s group by 1,2,3,4
  ), counts as (
    select s.member_id, s.session_id, s.visit_id, s.screen, a.key, sum(a.value::integer) as n
    from segments s cross join lateral jsonb_each_text(s.actions) a group by 1,2,3,4,5
  )
  select t.*, coalesce(c.actions, '{}'::jsonb) from totals t left join (
    select x.member_id,x.session_id,x.visit_id,x.screen,jsonb_object_agg(x.key,x.n) as actions
    from counts x group by 1,2,3,4
  ) c using (member_id,session_id,visit_id,screen);
$$;
revoke all on function public.rm_activity_visits(uuid,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.rm_activity_visits(uuid,timestamptz,timestamptz) to service_role;

-- A daily job also expires records when a workspace stops sending activity.
create extension if not exists pg_cron;
select cron.schedule('rm-expire-activity', '17 2 * * *',
  $$delete from public.rm_activity_segments where recorded_at < now() - interval '30 days'$$);
commit;
