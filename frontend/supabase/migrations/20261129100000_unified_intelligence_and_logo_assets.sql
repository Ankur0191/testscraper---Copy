-- Canonical cross-pillar intelligence feed and persistent competitor logo assets.
-- The existing intelligence_notifications table is the shared event stream read by
-- notification center, CEO dashboard and What Changed. Source records remain in their
-- pillar tables; these triggers normalize every new intelligence event into the stream.

alter table public.competitors
  add column if not exists logo_storage_path text,
  add column if not exists logo_updated_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.notify_social_post_insert()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  competitor_row public.competitors%rowtype;
  post_title text;
begin
  select * into competitor_row from public.competitors
  where id = new.competitor_id and organization_id = new.organization_id and is_tracked is true;
  if not found then return new; end if;
  post_title := left(regexp_replace(coalesce(new.post_text, ''), '\s+', ' ', 'g'), 180);
  if post_title = '' then post_title := 'New ' || coalesce(new.platform, 'social') || ' activity'; end if;

  insert into public.intelligence_notifications (
    organization_id, competitor_id, pillar, event_type, title, summary, source_url,
    entity_type, entity_id, label, is_new, payload
  )
  select new.organization_id, new.competitor_id, 'digital', 'social_post',
    post_title, nullif(new.post_text, ''), nullif(new.post_url, ''),
    'social_post', new.id, 'new', true,
    jsonb_build_object(
      'company_name', competitor_row.name, 'company_slug', competitor_row.slug,
      'platform', new.platform, 'author_username', new.author_username,
      'tracked_handle', new.tracked_handle, 'post_type', new.post_type,
      'is_thread_reply', new.is_thread_reply, 'published_at', new.published_at,
      'source_title', initcap(coalesce(new.platform, 'social')) || ' · ' || coalesce(new.author_username, competitor_row.name)
    )
  where not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = new.organization_id and n.entity_type = 'social_post' and n.entity_id = new.id
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_social_post_insert on public.social_posts;
create trigger trg_notify_social_post_insert after insert on public.social_posts
for each row execute function public.notify_social_post_insert();

create or replace function public.notify_hiring_snapshot_insert()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  competitor_row public.competitors%rowtype;
  change_label text;
begin
  select * into competitor_row from public.competitors
  where id = new.competitor_id and organization_id = new.organization_id and is_tracked is true;
  if not found then return new; end if;
  change_label := lower(coalesce(nullif(new.change_type, ''), 'new'));

  insert into public.intelligence_notifications (
    organization_id, competitor_id, pillar, event_type, title, summary, source_url,
    entity_type, entity_id, label, is_new, payload
  )
  select new.organization_id, new.competitor_id, 'operational', 'hiring_job_' || change_label,
    case when change_label = 'new' then 'New hiring signal: ' else 'Hiring update: ' end || new.title,
    concat_ws(' · ', nullif(new.location, ''), nullif(new.employment_type, ''), nullif(new.work_arrangement, '')),
    nullif(new.canonical_url, ''), 'hiring_job_snapshot', new.id, 'new', true,
    jsonb_build_object(
      'company_name', competitor_row.name, 'company_slug', competitor_row.slug,
      'job_id', new.job_id, 'change_type', change_label, 'location', new.location,
      'employment_type', new.employment_type, 'work_arrangement', new.work_arrangement,
      'posted_at', new.posted_at, 'published_at', coalesce(new.posted_at, new.observed_at),
      'source_title', 'Hiring intelligence'
    )
  where not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = new.organization_id and n.entity_type = 'hiring_job_snapshot' and n.entity_id = new.id
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_hiring_snapshot_insert on public.hiring_job_snapshots;
create trigger trg_notify_hiring_snapshot_insert after insert on public.hiring_job_snapshots
for each row execute function public.notify_hiring_snapshot_insert();

create or replace function public.notify_financial_signal_insert()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  competitor_row public.competitors%rowtype;
  evidence_url text;
begin
  select * into competitor_row from public.competitors
  where id = new.competitor_id and is_tracked is true;
  if not found then return new; end if;
  evidence_url := coalesce(new.evidence->>'source_url', new.evidence->>'url');

  insert into public.intelligence_notifications (
    organization_id, competitor_id, pillar, event_type, title, summary, source_url,
    entity_type, entity_id, label, is_new, payload
  )
  select competitor_row.organization_id, new.competitor_id, 'operational', 'financial_signal',
    coalesce(nullif(new.signal_title, ''), 'Financial signal detected'),
    nullif(new.signal_summary, ''), evidence_url, 'financial_signal', new.id, 'new', true,
    jsonb_build_object(
      'company_name', competitor_row.name, 'company_slug', competitor_row.slug,
      'category', new.signal_type, 'severity', new.severity, 'direction', new.direction,
      'signal_strength', new.signal_strength, 'fiscal_year', new.fiscal_year,
      'fiscal_period', new.fiscal_period, 'source_title', 'Financial intelligence'
    )
  where not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = competitor_row.organization_id and n.entity_type = 'financial_signal' and n.entity_id = new.id
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_financial_signal_insert on public.financial_signals;
create trigger trg_notify_financial_signal_insert after insert on public.financial_signals
for each row execute function public.notify_financial_signal_insert();

create or replace function public.notify_governance_change_insert()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  competitor_row public.competitors%rowtype;
  row_data jsonb := to_jsonb(new);
  entity_label text;
  entity_title text;
  entity_summary text;
  source_url text;
  entity_name text;
begin
  select * into competitor_row from public.competitors
  where id = new.competitor_id and organization_id = new.organization_id and is_tracked is true;
  if not found then return new; end if;

  entity_name := coalesce(nullif(row_data->>'name', ''), 'Unknown');
  if tg_table_name = 'governance_executives' then
    entity_label := 'executive';
    entity_title := 'Leadership record added: ' || entity_name;
    entity_summary := concat_ws(' · ', nullif(row_data->>'role', ''), nullif(row_data->>'sub_role', ''));
  elsif tg_table_name = 'governance_board_members' then
    entity_label := 'board_member';
    entity_title := 'Board record added: ' || entity_name;
    entity_summary := concat_ws(' · ', nullif(row_data->>'role', ''), nullif(row_data->>'sub_role', ''));
  else
    entity_label := 'shareholder';
    entity_title := 'Ownership record added: ' || entity_name;
    entity_summary := 'Ownership: ' || coalesce(row_data->>'percentage', 'not stated') || '%';
  end if;

  select s.url into source_url from public.intelligence_sources s
  where s.id = nullif(row_data->>'source_id', '')::uuid;

  insert into public.intelligence_notifications (
    organization_id, competitor_id, pillar, event_type, title, summary, source_url,
    entity_type, entity_id, label, is_new, payload
  )
  select new.organization_id, new.competitor_id, 'operational', 'governance_' || entity_label,
    entity_title, entity_summary, source_url, 'governance_' || entity_label, new.id, 'new', true,
    jsonb_build_object(
      'company_name', competitor_row.name, 'company_slug', competitor_row.slug,
      'person_name', entity_name, 'role', row_data->>'role', 'sub_role', row_data->>'sub_role',
      'since', row_data->>'since', 'percentage', row_data->>'percentage',
      'source_title', 'Governance intelligence'
    )
  where not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = new.organization_id
      and n.entity_type = 'governance_' || entity_label and n.entity_id = new.id
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_governance_executive_insert on public.governance_executives;
create trigger trg_notify_governance_executive_insert after insert on public.governance_executives
for each row execute function public.notify_governance_change_insert();

drop trigger if exists trg_notify_governance_board_insert on public.governance_board_members;
create trigger trg_notify_governance_board_insert after insert on public.governance_board_members
for each row execute function public.notify_governance_change_insert();

drop trigger if exists trg_notify_governance_shareholder_insert on public.governance_shareholders;
create trigger trg_notify_governance_shareholder_insert after insert on public.governance_shareholders
for each row execute function public.notify_governance_change_insert();

create or replace function public.notify_leap_strategy_research_insert()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  competitor_row public.competitors%rowtype;
begin
  select * into competitor_row from public.competitors
  where id = new.competitor_id and organization_id = new.organization_id and is_tracked is true;
  if not found then return new; end if;

  insert into public.intelligence_notifications (
    organization_id, competitor_id, pillar, event_type, title, summary, source_url,
    entity_type, entity_id, label, is_new, payload
  )
  select new.organization_id, new.competitor_id, 'operational', 'strategic_intelligence',
    coalesce(nullif(new.title, ''), 'Strategic intelligence update'),
    coalesce(nullif(new.evidence, ''), nullif(new.strategic_implication, ''), new.recommended_action),
    nullif(new.source_url, ''), 'leap_strategy_research', new.id, 'new', true,
    jsonb_build_object(
      'company_name', coalesce(new.company_name, competitor_row.name), 'company_slug', competitor_row.slug,
      'category', new.signal_type, 'classification', new.classification, 'leap_theme', new.leap_theme,
      'strategic_implication', new.strategic_implication, 'recommended_action', new.recommended_action,
      'geography', new.geography, 'business_line', new.service_line,
      'published_at', new.source_published_at, 'source_title', new.source_name,
      'confidence', new.confidence, 'priority', new.priority
    )
  where not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = new.organization_id and n.entity_type = 'leap_strategy_research' and n.entity_id = new.id
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_leap_strategy_research_insert on public.leap_strategy_research;
create trigger trg_notify_leap_strategy_research_insert after insert on public.leap_strategy_research
for each row execute function public.notify_leap_strategy_research_insert();

-- Backfill last seven days of social and LEAP intelligence as already-seen history.
insert into public.intelligence_notifications (
  organization_id, competitor_id, pillar, event_type, title, summary, source_url,
  entity_type, entity_id, label, is_new, payload, created_at
)
select s.organization_id, s.competitor_id, 'digital', 'social_post',
  left(regexp_replace(coalesce(s.post_text, 'Social post'), '\s+', ' ', 'g'), 180),
  nullif(s.post_text, ''), nullif(s.post_url, ''), 'social_post', s.id, 'updated', false,
  jsonb_build_object(
    'company_name', c.name, 'company_slug', c.slug, 'platform', s.platform,
    'author_username', s.author_username, 'tracked_handle', s.tracked_handle,
    'post_type', s.post_type, 'is_thread_reply', s.is_thread_reply,
    'published_at', s.published_at,
    'source_title', initcap(coalesce(s.platform, 'social')) || ' · ' || coalesce(s.author_username, c.name)
  ), coalesce(s.collected_at, s.created_at)
from public.social_posts s
join public.competitors c on c.id = s.competitor_id and c.organization_id = s.organization_id
where c.is_tracked is true
  and coalesce(s.published_at, s.created_at) >= now() - interval '7 days'
  and not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = s.organization_id and n.entity_type = 'social_post' and n.entity_id = s.id
  );

insert into public.intelligence_notifications (
  organization_id, competitor_id, pillar, event_type, title, summary, source_url,
  entity_type, entity_id, label, is_new, payload, created_at
)
select l.organization_id, l.competitor_id, 'operational', 'strategic_intelligence',
  coalesce(nullif(l.title, ''), 'Strategic intelligence update'),
  coalesce(nullif(l.evidence, ''), nullif(l.strategic_implication, ''), l.recommended_action),
  nullif(l.source_url, ''), 'leap_strategy_research', l.id, 'updated', false,
  jsonb_build_object(
    'company_name', coalesce(l.company_name, c.name), 'company_slug', c.slug,
    'category', l.signal_type, 'classification', l.classification, 'leap_theme', l.leap_theme,
    'strategic_implication', l.strategic_implication, 'recommended_action', l.recommended_action,
    'geography', l.geography, 'business_line', l.service_line,
    'published_at', l.source_published_at, 'source_title', l.source_name,
    'confidence', l.confidence, 'priority', l.priority
  ), coalesce(l.source_published_at, l.created_at)
from public.leap_strategy_research l
join public.competitors c on c.id = l.competitor_id and c.organization_id = l.organization_id
where c.is_tracked is true
  and coalesce(l.source_published_at, l.created_at) >= now() - interval '7 days'
  and not exists (
    select 1 from public.intelligence_notifications n
    where n.organization_id = l.organization_id and n.entity_type = 'leap_strategy_research' and n.entity_id = l.id
  );

comment on column public.competitors.logo_storage_path is
  'Persistent Supabase Storage object path for the downloaded company logo.';
