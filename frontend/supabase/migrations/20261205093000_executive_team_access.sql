-- Executive team access: secure invitations, independent job titles and per-pillar grants.
-- Owner remains the sole workspace owner. C-suite titles are separate from application roles.

alter table public.organization_members
  add column if not exists title text,
  add column if not exists pillar_access jsonb not null default '{}'::jsonb,
  add column if not exists permissions jsonb not null default '{}'::jsonb;

create table if not exists public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  full_name text,
  executive_title text not null,
  role text not null default 'member'
    check (role in ('admin', 'member', 'viewer')),
  pillar_access jsonb not null default '{}'::jsonb,
  permissions jsonb not null default '{}'::jsonb,
  invited_by uuid not null references auth.users(id) on delete restrict,
  invited_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'cancelled', 'expired', 'failed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  constraint organization_invites_email_normalized check (email = lower(trim(email)))
);

create unique index if not exists organization_invites_one_pending_per_email
  on public.organization_invites (organization_id, email)
  where status = 'pending';

create index if not exists organization_invites_org_status_created
  on public.organization_invites (organization_id, status, created_at desc);

alter table public.organization_invites enable row level security;
revoke all on public.organization_invites from anon, authenticated;
grant all on public.organization_invites to service_role;

create or replace function public.complete_workspace_invitation(
  p_invitation_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_invite public.organization_invites%rowtype;
  v_email text;
begin
  select lower(email)
    into v_email
    from auth.users
   where id = p_user_id
     and email_confirmed_at is not null;

  if v_email is null then
    raise exception 'The invited email address has not been verified.';
  end if;

  select *
    into v_invite
    from public.organization_invites
   where id = p_invitation_id
     and lower(email) = v_email
     and status = 'pending'
     and expires_at > now()
   for update;

  if not found then
    raise exception 'This invitation is invalid, expired, or has already been used.';
  end if;

  if v_invite.invited_user_id is not null
     and v_invite.invited_user_id <> p_user_id then
    raise exception 'This invitation belongs to a different account.';
  end if;

  insert into public.organization_members (
    organization_id, user_id, role, title, pillar_access, permissions
  )
  values (
    v_invite.organization_id,
    p_user_id,
    v_invite.role,
    v_invite.executive_title,
    v_invite.pillar_access,
    v_invite.permissions
  )
  on conflict (organization_id, user_id) do nothing;

  if not found then
    raise exception 'This account is already a member of the invited workspace.';
  end if;

  update public.organization_invites
     set status = 'accepted',
         accepted_at = now()
   where id = v_invite.id;

  return jsonb_build_object(
    'success', true,
    'organization_id', v_invite.organization_id,
    'role', v_invite.role,
    'title', v_invite.executive_title
  );
end;
$$;

revoke all on function public.complete_workspace_invitation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.complete_workspace_invitation(uuid, uuid) to service_role;

-- Permission levels: none=0, read=1, contribute=2, admin=3.
-- Owner always retains full access. Other members are evaluated per pillar.
create or replace function public.has_org_pillar_access(
  p_organization_id uuid,
  p_pillar text,
  p_required_level text default 'read'
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.organization_members om
     where om.organization_id = p_organization_id
       and om.user_id = (select auth.uid())
       and (
         om.role = 'owner'
         or
         (case lower(coalesce(om.pillar_access ->> p_pillar, 'none'))
            when 'full' then 3
            when 'admin' then 3
            when 'contribute' then 2
            when 'read' then 1
            else 0
          end)
         >=
         (case lower(coalesce(p_required_level, 'read'))
            when 'admin' then 3
            when 'contribute' then 2
            when 'read' then 1
            else 0
          end)
       )
  );
$$;

revoke all on function public.has_org_pillar_access(uuid, text, text) from public, anon;
grant execute on function public.has_org_pillar_access(uuid, text, text) to authenticated, service_role;

-- Financial records are linked to a tenant through competitors.competitor_id.
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'financial_sources', 'financial_facts', 'financial_segments',
    'financial_guidance', 'financial_commentary', 'financial_signals',
    'financial_extraction_jobs'
  ]
  loop
    execute format('drop policy if exists financial_pillar_read on public.%I', v_table);
    execute format(
      'create policy financial_pillar_read on public.%I for select to authenticated using (exists (select 1 from public.competitors c where c.id = %I.competitor_id and public.has_org_pillar_access(c.organization_id, ''financial'', ''read'')))',
      v_table, v_table
    );
  end loop;
end $$;

-- Governance pillar.
drop policy if exists "Admins can delete" on public.governance_board_members;
drop policy if exists "Org members can insert board members" on public.governance_board_members;
drop policy if exists "Org members can view board members" on public.governance_board_members;
drop policy if exists governance_pillar_update on public.governance_board_members;
create policy governance_pillar_read on public.governance_board_members
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'read'));
create policy governance_pillar_insert on public.governance_board_members
  for insert to authenticated with check (public.has_org_pillar_access(organization_id, 'governance', 'contribute'));
create policy governance_pillar_update on public.governance_board_members
  for update to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'contribute'))
  with check (public.has_org_pillar_access(organization_id, 'governance', 'contribute'));
create policy governance_pillar_delete on public.governance_board_members
  for delete to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'admin'));

drop policy if exists "Admins can delete" on public.governance_executives;
drop policy if exists "Org members can insert executives" on public.governance_executives;
drop policy if exists "Org members can view executives" on public.governance_executives;
drop policy if exists governance_pillar_update on public.governance_executives;
create policy governance_pillar_read on public.governance_executives
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'read'));
create policy governance_pillar_insert on public.governance_executives
  for insert to authenticated with check (public.has_org_pillar_access(organization_id, 'governance', 'contribute'));
create policy governance_pillar_update on public.governance_executives
  for update to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'contribute'))
  with check (public.has_org_pillar_access(organization_id, 'governance', 'contribute'));
create policy governance_pillar_delete on public.governance_executives
  for delete to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'admin'));

drop policy if exists "Admins can delete" on public.governance_shareholders;
drop policy if exists "Org members can insert shareholders" on public.governance_shareholders;
drop policy if exists "Org members can view shareholders" on public.governance_shareholders;
drop policy if exists governance_pillar_update on public.governance_shareholders;
create policy governance_pillar_read on public.governance_shareholders
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'read'));
create policy governance_pillar_insert on public.governance_shareholders
  for insert to authenticated with check (public.has_org_pillar_access(organization_id, 'governance', 'contribute'));
create policy governance_pillar_update on public.governance_shareholders
  for update to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'contribute'))
  with check (public.has_org_pillar_access(organization_id, 'governance', 'contribute'));
create policy governance_pillar_delete on public.governance_shareholders
  for delete to authenticated using (public.has_org_pillar_access(organization_id, 'governance', 'admin'));

-- News & M&A: tenant-scoped news items and competitor-linked event/article feeds.
drop policy if exists "Org members can view news" on public.news_items;
drop policy if exists "Admins can delete" on public.news_items;
create policy news_pillar_read on public.news_items
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'news', 'read'));
create policy news_pillar_delete on public.news_items
  for delete to authenticated using (public.has_org_pillar_access(organization_id, 'news', 'admin'));

drop policy if exists "Org members can view competitor news events" on public.news_events;
create policy news_pillar_events_read on public.news_events
  for select to authenticated using (
    exists (
      select 1 from public.competitors c
       where (c.slug = news_events.company_id or c.external_id = news_events.company_id)
         and public.has_org_pillar_access(c.organization_id, 'news', 'read')
    )
  );

drop policy if exists "Org members can view linked news articles" on public.news_articles;
create policy news_pillar_articles_read on public.news_articles
  for select to authenticated using (
    exists (
      select 1
        from public.news_events e
        join public.competitors c
          on (c.slug = e.company_id or c.external_id = e.company_id)
       where e.article_id = news_articles.id
         and public.has_org_pillar_access(c.organization_id, 'news', 'read')
    )
  );

drop policy if exists developments_pillar_read on public.developments;
create policy developments_pillar_read on public.developments
  for select to authenticated using (
    exists (
      select 1 from public.competitors c
       where (c.slug = developments.company_id or c.external_id = developments.company_id)
         and public.has_org_pillar_access(c.organization_id, 'news', 'read')
    )
  );

-- LinkedIn / workforce pillar.
drop policy if exists "Org members can view hiring jobs" on public.hiring_jobs;
drop policy if exists "Org members can view hiring snapshots" on public.hiring_job_snapshots;
drop policy if exists "Org members can view hiring job observations" on public.hiring_job_observations;
drop policy if exists "Org members can view hiring runs" on public.hiring_runs;
drop policy if exists "Org members can view hiring targets" on public.hiring_targets;
drop policy if exists "Org members can view hiring run targets" on public.hiring_run_targets;
drop policy if exists career_jobs_member_read on public.career_jobs;
drop policy if exists career_job_snapshots_member_read on public.career_job_snapshots;
drop policy if exists career_sources_member_read on public.career_sources;

create policy linkedin_hiring_jobs_read on public.hiring_jobs
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_hiring_snapshots_read on public.hiring_job_snapshots
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_hiring_observations_read on public.hiring_job_observations
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_hiring_runs_read on public.hiring_runs
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_hiring_targets_read on public.hiring_targets
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_hiring_run_targets_read on public.hiring_run_targets
  for select to authenticated using (
    exists (
      select 1 from public.hiring_runs r
       where r.run_id = hiring_run_targets.run_id
         and public.has_org_pillar_access(r.organization_id, 'linkedin', 'read')
    )
  );
create policy linkedin_career_jobs_read on public.career_jobs
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_career_snapshots_read on public.career_job_snapshots
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));
create policy linkedin_career_sources_read on public.career_sources
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));

-- The LEAP research and business-model canvas modules are the currently deployed
-- strategic/reports surfaces. No pricing-specific persistence table exists yet.
drop policy if exists "Leap strategy research deletable by workspace admins" on public.leap_strategy_research;
drop policy if exists "Leap strategy research editable by workspace editors" on public.leap_strategy_research;
drop policy if exists "Leap strategy research readable by workspace members" on public.leap_strategy_research;
drop policy if exists "Leap strategy research updatable by workspace editors" on public.leap_strategy_research;
create policy expansion_pillar_read on public.leap_strategy_research
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'expansion', 'read'));
create policy expansion_pillar_insert on public.leap_strategy_research
  for insert to authenticated with check (public.has_org_pillar_access(organization_id, 'expansion', 'contribute'));
create policy expansion_pillar_update on public.leap_strategy_research
  for update to authenticated using (public.has_org_pillar_access(organization_id, 'expansion', 'contribute'))
  with check (public.has_org_pillar_access(organization_id, 'expansion', 'contribute'));
create policy expansion_pillar_delete on public.leap_strategy_research
  for delete to authenticated using (public.has_org_pillar_access(organization_id, 'expansion', 'admin'));

drop policy if exists "business model canvases editable by workspace editors" on public.business_model_canvases;
drop policy if exists "business model canvases readable by workspace members" on public.business_model_canvases;
drop policy if exists "business model canvases updatable by workspace editors" on public.business_model_canvases;
create policy reports_pillar_read on public.business_model_canvases
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'reports', 'read'));
create policy reports_pillar_insert on public.business_model_canvases
  for insert to authenticated with check (public.has_org_pillar_access(organization_id, 'reports', 'contribute'));
create policy reports_pillar_update on public.business_model_canvases
  for update to authenticated using (public.has_org_pillar_access(organization_id, 'reports', 'contribute'))
  with check (public.has_org_pillar_access(organization_id, 'reports', 'contribute'));
