-- The hiring_target_freshness view derives from hiring_targets, whose base-table policy is applied in the main migration.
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
