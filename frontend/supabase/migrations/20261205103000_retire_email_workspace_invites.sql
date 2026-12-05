-- Retire the email-based invitation acceptance path.
-- New workspace accounts are created directly by the Owner with an initial password.
update public.organization_invites
   set status = 'cancelled'
 where status = 'pending';

drop function if exists public.complete_workspace_invitation(uuid, uuid);
