-- Safety stop for the old production Team page while it is being replaced.
-- The legacy server action inserts this row before calling inviteUserByEmail.
-- The new manual-account action only reads/updates legacy rows and does not insert.
revoke insert on table public.organization_invites from service_role;
