begin;
create table if not exists public.competitor_pins (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  competitor_id uuid not null references public.competitors(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, organization_id, competitor_id)
);
alter table public.competitor_pins enable row level security;
revoke all on public.competitor_pins from public, anon, authenticated;
grant select, insert, delete on public.competitor_pins to authenticated;
drop policy if exists personal_pins on public.competitor_pins;
create policy personal_pins on public.competitor_pins for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.organization_members m
    where m.user_id = (select auth.uid()) and m.organization_id = competitor_pins.organization_id)
  and exists (select 1 from public.competitors c
    where c.id = competitor_pins.competitor_id and c.organization_id = competitor_pins.organization_id)
);
commit;
