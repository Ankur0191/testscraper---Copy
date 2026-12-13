-- Per-user preference for the optional animated reveal in Executive Briefing.
alter table public.profiles
  add column if not exists briefing_live_effects boolean not null default false;

comment on column public.profiles.briefing_live_effects is
  'Whether this user has enabled the optional typing and editorial image reveal effects in Briefing.';
