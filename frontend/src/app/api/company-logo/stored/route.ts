import { NextRequest } from "next/server";
import { createServerSupabaseClient, createServiceRoleClient } from "@/lib/supabase/server";
import { resolveTenant } from "@/lib/tenant/resolveTenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "company-logos";

function normalizeDomain(value: string): string | null {
  const raw = value.trim().toLowerCase();
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const domain = url.hostname.replace(/^www\./, "");
    if (!domain.includes(".") || domain.length > 253) return null;
    if (!domain.split(".").every((part) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(part))) return null;
    return domain;
  } catch {
    return null;
  }
}

function normalizeName(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 120);
}

function missing() {
  return new Response(null, {
    status: 404,
    headers: {
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Serves the exact logo already stored in Supabase from the RivalMap origin.
 * This avoids fragile third-party image/CORS/cache paths in every UI component.
 * The requested company is always resolved inside the host's authenticated tenant.
 */
export async function GET(request: NextRequest) {
  try {
    const tenant = await resolveTenant();
    if (!tenant) return missing();

    const auth = await createServerSupabaseClient();
    const { data: authData, error: authError } = await auth.auth.getUser();
    if (authError || !authData.user) return missing();

    const { data: membership, error: membershipError } = await auth
      .from("organization_members")
      .select("id")
      .eq("organization_id", tenant.id)
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (membershipError || !membership) return missing();

    const query = request.nextUrl.searchParams;
    const domain = normalizeDomain(query.get("domain") ?? "");
    const name = normalizeName(query.get("name") ?? "");
    if (!domain && !name) return new Response(null, { status: 400 });

    const service = await createServiceRoleClient();
    let companyQuery = (service.from("competitors") as any)
      .select("logo_storage_path")
      .eq("organization_id", tenant.id)
      .eq("is_tracked", true);

    companyQuery = domain ? companyQuery.eq("domain", domain) : companyQuery.eq("name", name);
    const { data: company, error: companyError } = await companyQuery.maybeSingle();
    if (companyError || !company?.logo_storage_path) return missing();

    const { data: image, error: downloadError } = await service.storage
      .from(BUCKET)
      .download(company.logo_storage_path);
    if (downloadError || !image) {
      console.error("[RivalMap] Stored competitor logo could not be read.", {
        organizationId: tenant.id,
        domain,
        error: downloadError?.message,
      });
      return missing();
    }

    const contentType = image.type || "image/png";
    const bytes = await image.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
        "Vary": "Cookie",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (error) {
    console.error("[RivalMap] Stored competitor logo route failed.", error);
    return missing();
  }
}
