"use server";

import { createServerSupabaseClient, createServiceRoleClient } from "@/lib/supabase/server";
import { resolveTenant } from "@/lib/tenant/resolveTenant";

type AppRole = "admin" | "member" | "viewer";
type AccessLevel = "none" | "read" | "contribute" | "admin";
type PillarCode = "financial" | "news" | "governance" | "linkedin" | "pricing" | "expansion" | "reports";

const PILLARS: PillarCode[] = [
  "financial", "news", "governance", "linkedin", "pricing", "expansion", "reports",
];
const VALID_LEVELS: AccessLevel[] = ["none", "read", "contribute", "admin"];

function fail(message: string): never {
  throw new Error(message);
}

function sanitizePillarAccess(input: Record<string, unknown> | undefined) {
  const access: Record<PillarCode, AccessLevel> = {
    financial: "none",
    news: "none",
    governance: "none",
    linkedin: "none",
    pricing: "none",
    expansion: "none",
    reports: "none",
  };

  for (const pillar of PILLARS) {
    const value = input?.[pillar];
    if (typeof value !== "string" || !VALID_LEVELS.includes(value as AccessLevel)) continue;

    // These datasets are ingestion-managed/read-only in the current deployment.
    if (pillar === "pricing") continue; // No dedicated Pricing dataset is deployed yet.
    if (pillar === "financial" || pillar === "linkedin") {
      access[pillar] = value === "none" ? "none" : "read";
      continue;
    }

    access[pillar] = value as AccessLevel;
  }

  const rank: Record<AccessLevel, number> = { none: 0, read: 1, contribute: 2, admin: 3 };
  const permissions = Object.fromEntries(
    PILLARS.map((pillar) => {
      const level = access[pillar];
      const score = rank[level];
      return [pillar, {
        view: score >= 1,
        create: score >= 2,
        edit: score >= 2,
        delete: score >= 3,
        manage: score >= 3,
      }];
    })
  );

  return { pillarAccess: access, permissions };
}

async function getOwnerContext() {
  const session = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user?.email) fail("Your session has expired. Sign in again.");

  const tenant = await resolveTenant();
  if (!tenant) fail("The active RivalMap workspace could not be resolved.");

  const admin = await createServiceRoleClient() as any;
  const { data: member, error } = await admin
    .from("organization_members")
    .select("id, role")
    .eq("organization_id", tenant.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !member) fail("You are not a member of this workspace.");
  if (member.role !== "owner") fail("Only the workspace Owner can create executives or change team access.");

  return { session, admin, user, tenant, member };
}

export async function getTeamPageData() {
  const { admin, user, tenant } = await getOwnerContext();

  const [membersResult, invitesResult, profilesResult, usersResult] = await Promise.all([
    admin.from("organization_members")
      .select("id, user_id, role, title, pillar_access, permissions, joined_at")
      .eq("organization_id", tenant.id)
      .order("joined_at", { ascending: true }),
    admin.from("organization_invites")
      .select("id, email, full_name, executive_title, role, pillar_access, permissions, status, created_at, expires_at")
      .eq("organization_id", tenant.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    admin.from("profiles")
      .select("id, full_name, avatar_url")
      .order("created_at", { ascending: true }),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);

  if (membersResult.error) fail("Team members could not be loaded: " + membersResult.error.message);
  if (invitesResult.error) fail("Pending invitations could not be loaded: " + invitesResult.error.message);
  if (profilesResult.error) fail("Member profiles could not be loaded: " + profilesResult.error.message);
  if (usersResult.error) fail("Member email addresses could not be loaded: " + usersResult.error.message);

  const profiles = new Map((profilesResult.data ?? []).map((row: any) => [row.id, row]));
  const users = new Map((usersResult.data.users ?? []).map((row: any) => [row.id, row]));
  const members = (membersResult.data ?? []).map((row: any) => {
    const profile = profiles.get(row.user_id) as any;
    const authUser = users.get(row.user_id) as any;
    return {
      id: row.id,
      userId: row.user_id,
      name: profile?.full_name || authUser?.user_metadata?.full_name || authUser?.email || "Workspace member",
      email: authUser?.email ?? "",
      avatarUrl: profile?.avatar_url ?? null,
      role: row.role as "owner" | AppRole,
      title: row.title ?? (row.role === "owner" ? "Workspace Owner" : ""),
      pillarAccess: row.pillar_access ?? {},
      permissions: row.permissions ?? {},
      joinedAt: row.joined_at,
      isCurrentUser: row.user_id === user.id,
    };
  });

  return {
    workspaceName: tenant.name,
    members,
    invitations: (invitesResult.data ?? []).map((row: any) => ({
      id: row.id,
      email: row.email,
      fullName: row.full_name ?? "",
      title: row.executive_title,
      role: row.role,
      pillarAccess: row.pillar_access ?? {},
      permissions: row.permissions ?? {},
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    })),
  };
}

export async function createWorkspaceInvitation(input: {
  email: string;
  fullName: string;
  title: string;
  role: AppRole;
  pillarAccess: Record<string, unknown>;
}) {
  const { admin, user, tenant } = await getOwnerContext();
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const title = input.title.trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Enter a valid work email address.");
  if (!title || title.length < 2 || title.length > 100) fail("Enter the executive title, such as CFO or Chief Strategy Officer.");
  if (!["admin", "member", "viewer"].includes(input.role)) fail("Choose Admin, Member, or Viewer. Owner access cannot be delegated.");

  const { pillarAccess, permissions } = sanitizePillarAccess(input.pillarAccess);

  const { data: existing, error: existingError } = await admin
    .from("organization_invites")
    .select("id")
    .eq("organization_id", tenant.id)
    .eq("email", email)
    .eq("status", "pending")
    .maybeSingle();

  if (existingError) fail("Existing invitations could not be checked: " + existingError.message);
  if (existing) fail("A pending invitation already exists for this email. Revoke it before sending another.");

  const { data: allMembers, error: membersError } = await admin
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", tenant.id);
  if (membersError) fail("Existing workspace membership could not be checked.");

  const { data: usersData, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) fail("Existing accounts could not be checked: " + usersError.message);
  const existingUser = (usersData.users ?? []).find((row: any) => row.email?.toLowerCase() === email);
  if (existingUser && (allMembers ?? []).some((row: any) => row.user_id === existingUser.id)) {
    fail("This person is already a member of the workspace.");
  }
  if (existingUser) {
    fail("This email already has a RivalMap account. Ask them to sign in first; this secure email-invite flow is for new accounts.");
  }

  const { data: invitation, error: insertError } = await admin
    .from("organization_invites")
    .insert({
      organization_id: tenant.id,
      email,
      full_name: fullName || null,
      executive_title: title,
      role: input.role,
      pillar_access: pillarAccess,
      permissions,
      invited_by: user.id,
      status: "pending",
    })
    .select("id, expires_at")
    .single();

  if (insertError || !invitation) fail("The invitation could not be saved: " + (insertError?.message ?? "Unknown database error."));

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://demo.rivalmap.ai").replace(/\/$/, "");
  const redirectTo = appUrl + "/auth/callback?next=%2Fset-password";
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: {
      full_name: fullName || title,
      executive_title: title,
      organization_name: tenant.name,
    },
  });

  if (inviteError || !invited?.user) {
    await admin.from("organization_invites")
      .update({ status: "failed" })
      .eq("id", invitation.id);
    const rawMessage = inviteError?.message ?? "The Auth provider did not return an invited user.";
    fail("Invitation email could not be sent: " + rawMessage);
  }

  const { error: updateError } = await admin
    .from("organization_invites")
    .update({ invited_user_id: invited.user.id })
    .eq("id", invitation.id);

  if (updateError) {
    // The Supabase invitation email has already been sent. Keep the invite row pending
    // so the recipient can still complete setup by their verified email address.
    console.error("[Team] Could not store invited user id:", updateError.message);
  }

  return {
    success: true,
    email,
    title,
    role: input.role,
    expiresAt: invitation.expires_at,
  };
}

export async function cancelWorkspaceInvitation(invitationId: string) {
  const { admin, tenant } = await getOwnerContext();
  if (!invitationId) fail("Choose an invitation to revoke.");

  const { data: invitation, error: readError } = await admin
    .from("organization_invites")
    .select("id, invited_user_id, status")
    .eq("organization_id", tenant.id)
    .eq("id", invitationId)
    .maybeSingle();

  if (readError || !invitation || invitation.status !== "pending") {
    fail("This pending invitation could not be found.");
  }

  const { error } = await admin
    .from("organization_invites")
    .update({ status: "cancelled" })
    .eq("organization_id", tenant.id)
    .eq("id", invitationId)
    .eq("status", "pending");

  if (error) fail("The invitation could not be revoked: " + error.message);

  if (invitation.invited_user_id) {
    const { data: authResult } = await admin.auth.admin.getUserById(invitation.invited_user_id);
    if (authResult?.user && !authResult.user.email_confirmed_at) {
      await admin.auth.admin.deleteUser(invitation.invited_user_id);
    }
  }

  return { success: true };
}

export async function updateWorkspaceMember(input: {
  memberId: string;
  role: AppRole;
  title: string;
  pillarAccess: Record<string, unknown>;
}) {
  const { admin, tenant, user } = await getOwnerContext();
  if (!input.memberId) fail("Choose a team member.");
  if (user.id === input.memberId) fail("You cannot change your own owner access.");
  if (!["admin", "member", "viewer"].includes(input.role)) fail("Owner access cannot be delegated.");

  const { data: target, error: targetError } = await admin
    .from("organization_members")
    .select("id, user_id, role")
    .eq("organization_id", tenant.id)
    .eq("id", input.memberId)
    .maybeSingle();

  if (targetError || !target) fail("The selected member could not be found.");
  if (target.role === "owner") fail("The workspace Owner cannot be demoted or edited here.");
  if (target.user_id === user.id) fail("You cannot change your own owner access.");

  const title = input.title.trim();
  if (!title || title.length > 100) fail("Enter a valid job title.");
  const { pillarAccess, permissions } = sanitizePillarAccess(input.pillarAccess);

  const { error } = await admin
    .from("organization_members")
    .update({
      role: input.role,
      title,
      pillar_access: pillarAccess,
      permissions,
    })
    .eq("organization_id", tenant.id)
    .eq("id", input.memberId);

  if (error) fail("Member access could not be updated: " + error.message);
  return { success: true };
}

export async function completeWorkspaceInvitation(password: string) {
  const session = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user?.id || !user.email) fail("Open the invitation link from your email before setting a password.");

  if (password.length < 12) fail("Use a password with at least 12 characters.");

  const admin = await createServiceRoleClient() as any;
  const email = user.email.toLowerCase();
  const { data: invitation, error: invitationError } = await admin
    .from("organization_invites")
    .select("id, full_name, invited_user_id")
    .eq("email", email)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (invitationError || !invitation) fail("No active invitation was found for this email. Ask the workspace Owner to send a fresh invitation.");
  if (invitation.invited_user_id && invitation.invited_user_id !== user.id) {
    fail("This invitation belongs to a different account.");
  }

  const { error: passwordError } = await session.auth.updateUser({ password });
  if (passwordError) fail("Your password could not be set: " + passwordError.message);

  const { error: completionError } = await admin.rpc("complete_workspace_invitation", {
    p_invitation_id: invitation.id,
    p_user_id: user.id,
  });
  if (completionError) fail("Your password was saved, but workspace access could not be activated: " + completionError.message);

  if (invitation.full_name) {
    await admin.from("profiles")
      .update({ full_name: invitation.full_name })
      .eq("id", user.id)
      .is("full_name", null);
  }

  return { success: true };
}
