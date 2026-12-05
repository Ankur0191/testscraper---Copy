-- Ensure the derived hiring freshness view honors the caller's underlying RLS policies.
alter view public.hiring_target_freshness set (security_invoker = true);
