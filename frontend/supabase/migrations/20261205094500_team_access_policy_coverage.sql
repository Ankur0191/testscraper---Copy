-- Fill the remaining policy gaps for tables that are already tenant-scoped.
drop policy if exists linkedin_hiring_freshness_read on public.hiring_target_freshness;
create policy linkedin_hiring_freshness_read on public.hiring_target_freshness
  for select to authenticated using (public.has_org_pillar_access(organization_id, 'linkedin', 'read'));

drop policy if exists reports_pillar_delete on public.business_model_canvases;
create policy reports_pillar_delete on public.business_model_canvases
  for delete to authenticated using (public.has_org_pillar_access(organization_id, 'reports', 'admin'));

drop policy if exists news_pillar_insert on public.news_items;
create policy news_pillar_insert on public.news_items
  for insert to authenticated with check (public.has_org_pillar_access(organization_id, 'news', 'contribute'));

drop policy if exists news_pillar_update on public.news_items;
create policy news_pillar_update on public.news_items
  for update to authenticated using (public.has_org_pillar_access(organization_id, 'news', 'contribute'))
  with check (public.has_org_pillar_access(organization_id, 'news', 'contribute'));
