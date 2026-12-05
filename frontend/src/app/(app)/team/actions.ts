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

  const [membersResult, profilesResult, usersResult] = await Promise.all([
    admin.from("organization_members")
      .select("id, user_id, role, title, pillar_access, permissions, joined_at")
      .eq("organization_id", tenant.id)
      .order("joined_at", { ascending: true }),
    admin.from("profiles")
      .select("id, full_name, avatar_url")
      .order("created_at", { ascending: true }),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);

  if (membersResult.error) fail("Team members could not be loaded: " + membersResult.error.message);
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
  };
}

export async function createWorkspaceAccount(input: {
  email: string;
  fullName: string;
  title: string;
  role: AppRole;
  password: string;
  pillarAccess: Record<string, unknown>;
}) {
  const { admin, user, tenant } = await getOwnerContext();
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const title = input.title.trim();
  const password = input.password;

  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) fail("Enter a valid work email address.");
  if (!title || title.length < 2 || title.length > 100) fail("Enter the executive title, such as CFO or Chief Strategy Officer.");
  if (!["admin", "member", "viewer"].includes(input.role)) fail("Choose Admin, Member, or Viewer. Owner access cannot be delegated.");
  if (typeof password !== "string" || password.length < 12 || password.length > 72) {
    fail("Set a password between 12 and 72 characters.");
  }

  const { pillarAccess, permissions } = sanitizePillarAccess(input.pillarAccess);

  // Look for a legacy pending invitation created by the previous email-based flow.
  // If it belongs to the same auth user, the Owner can finish account setup here
  // by replacing that invitation with a password set directly by the Owner.
  const { data: legacyInvite, error: inviteLookupError } = await admin
    .from("organization_invites")
    .select("id, invited_user_id")
    .eq("organization_id", tenant.id)
    .eq("email", email)
    .in("status", ["pending", "cancelled"])
    .maybeSingle();

  if (inviteLookupError) fail("Existing account records could not be checked: " + inviteLookupError.message);

  const { data: usersData, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) fail("Existing accounts could not be checked: " + usersError.message);

  const existingUser = (usersData.users ?? []).find((row: any) => row.email?.toLowerCase() === email);
  let authUser: any = null;
  let createdNewAuthUser = false;

  if (existingUser) {
    const { data: existingMember, error: memberLookupError } = await admin
      .from("organization_members")
      .select("id")
      .eq("organization_id", tenant.id)
      .eq("user_id", existingUser.id)
      .maybeSingle();

    if (memberLookupError) fail("Existing workspace membership could not be checked: " + memberLookupError.message);
    if (existingMember) fail("This person already has access to this workspace.");

    if (!legacyInvite || legacyInvite.invited_user_id !== existingUser.id) {
      fail("This email already has a RivalMap account. Use a different email address; existing accounts are not reset from this form.");
    }

    const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(existingUser.id, {
      password,
      email_confirm: true,
      user_metadata: {
        ...(existingUser.user_metadata ?? {}),
        full_name: fullName || title,
        executive_title: title,
        organization_name: tenant.name,
      },
    });

    if (updateError || !updated?.user) {
      fail("The existing unaccepted account could not be configured: " + (updateError?.message ?? "Unknown Auth error."));
    }
    authUser = updated.user;
  } else {
    // Supabase Auth admin.createUser creates the account directly and does NOT
    // send an invitation or confirmation email. The Owner supplies the password.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName || title,
        executive_title: title,
        organization_name: tenant.name,
      },
    });

    if (createError || !created?.user) {
      fail("The account could not be created: " + (createError?.message ?? "Unknown Auth error."));
    }
    authUser = created.user;
    createdNewAuthUser = true;
  }

  const { error: membershipError } = await admin
    .from("organization_members")
    .insert({
      organization_id: tenant.id,
      user_id: authUser.id,
      role: input.role,
      title,
      pillar_access: pillarAccess,
      permissions,
    });

  if (membershipError) {
    // Roll back a brand-new auth record if its workspace membership cannot be created.
    if (createdNewAuthUser) {
      await admin.auth.admin.deleteUser(authUser.id);
    }
    fail("The login account was created but workspace membership failed: " + membershipError.message);
  }

  await admin.from("profiles")
    .update({ full_name: fullName || title })
    .eq("id", authUser.id);

  if (legacyInvite) {
    await admin.from("organization_invites")
      .update({
        status: "accepted",
        invited_user_id: authUser.id,
        accepted_at: new Date().toISOString(),
      })
      .eq("id", legacyInvite.id);
  }

  return {
    success: true,
    email,
    fullName: fullName || title,
    title,
    role: input.role,
    userId: authUser.id,
  };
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
}\n