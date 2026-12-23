import type { SupabaseClient } from "@supabase/supabase-js";
import { getTenantContext } from "@/lib/tenant/getTenantContext";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { parseSegment } from "@/lib/activity/events";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin" ||
      request.headers.get("content-type") !== "application/json" ||
      Number(request.headers.get("content-length")) > 4096) return new Response(null, { status: 403 });
  const body = await request.text();
  if (body.length > 4096) return new Response(null, { status: 413 });
  const payload = await Promise.resolve().then(() => JSON.parse(body)).catch(() => null);
  const segment = parseSegment(payload);
  if (!segment) return new Response(null, { status: 400 });
  const { tenant, serverUser } = await getTenantContext();
  const member = serverUser?.member;
  if (!tenant || !member || member.organizationId !== tenant.id || member.id !== payload.member)
    return new Response(null, { status: 403 });
  // Bind to the current authenticated membership, including on delayed retries.
  const db = await createServiceRoleClient() as unknown as SupabaseClient;
  const { error } = await db.from("rm_activity_segments").upsert({
    ...segment, organization_id: tenant.id, member_id: member.id,
  }, { onConflict: "id", ignoreDuplicates: true });
  return new Response(null, { status: error ? 503 : 204 });
}
