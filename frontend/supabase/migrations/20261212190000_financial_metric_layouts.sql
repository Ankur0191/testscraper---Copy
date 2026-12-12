-- Personal card ordering for the Financial Intelligence pillar.
-- A layout is private to one user, workspace and selected competitor.

create table if not exists public.financial_metric_layouts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  pillar_slug text not null default 'financial-intelligence'
    check (pillar_slug = 'financial-intelligence'),
  company_id uuid not null references public.competitors(id) on delete cascade,
  card_order jsonb not null default '[]'::jsonb
    check (jsonb_typeof(card_order) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_metric_layouts_user_company_unique
    unique (organization_id, user_id, pillar_slug, company_id)
);

create index if not exists financial_metric_layouts_user_idx
  on public.financial_metric_layouts (user_id, organization_id, pillar_slug);

create or replace function public.set_financial_metric_layout_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists financial_metric_layouts_updated_at on public.financial_metric_layouts;
create trigger financial_metric_layouts_updated_at
  before update on public.financial_metric_layouts
  for each row execute function public.set_financial_metric_layout_updated_at();

alter table public.financial_metric_layouts enable row level security;
revoke all on public.financial_metric_layouts from anon, public;
grant select, insert, update on public.financial_metric_layouts to authenticated;

drop policy if exists "Users can view their financial metric layout" on public.financial_metric_layouts;
create policy "Users can view their financial metric layout"
  on public.financial_metric_layouts
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid())
        and om.organization_id = financial_metric_layouts.organization_id
    )
    and exists (
      select 1 from public.competitors c
      where c.id = financial_metric_layouts.company_id
        and c.organization_id = financial_metric_layouts.organization_id
    )
  );

drop policy if exists "Users can create their financial metric layout" on public.financial_metric_layouts;
create policy "Users can create their financial metric layout"
  on public.financial_metric_layouts
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid())
        and om.organization_id = financial_metric_layouts.organization_id
    )
    and exists (
      select 1 from public.competitors c
      where c.id = financial_metric_layouts.company_id
        and c.organization_id = financial_metric_layouts.organization_id
    )
  );

drop policy if exists "Users can update their financial metric layout" on public.financial_metric_layouts;
create policy "Users can update their financial metric layout"
  on public.financial_metric_layouts
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid())
        and om.organization_id = financial_metric_layouts.organization_id
    )
    and exists (
      select 1 from public.competitors c
      where c.id = financial_metric_layouts.company_id
        and c.organization_id = financial_metric_layouts.organization_id
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid())
        and om.organization_id = financial_metric_layouts.organization_id
    )
    and exists (
      select 1 from public.competitors c
      where c.id = financial_metric_layouts.company_id
        and c.organization_id = financial_metric_layouts.organization_id
    )
  );

comment on table public.financial_metric_layouts is
  'Per-user display ordering for normalized Financial Intelligence metric cards.';
