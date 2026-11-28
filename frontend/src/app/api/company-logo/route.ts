import { NextRequest } from "next/server";

const LOGO_CACHE_SECONDS = 60 * 60 * 24 * 30;
const CACHE_CONTROL = `public, max-age=${LOGO_CACHE_SECONDS}, s-maxage=${LOGO_CACHE_SECONDS}, stale-while-revalidate=604800`;
function isValidDomain(domain: string): boolean {
  const labels = domain.split(".");
  if (domain.length > 253 || labels.length < 2) return false;
  if (!/^[a-z]{2,63}$/.test(labels[labels.length - 1] ?? "")) return false;
  return labels.every((label) =>
    label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  );
}
const ALLOWED_SIZES = new Set([64, 128, 256]);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Same-origin Logo.dev image proxy.
 *
 * Next's Data Cache stores each (domain, size) response for 30 days, while
 * browser/CDN Cache-Control makes all CompanyLogo instances reuse that image
 * across routes and visits. Only validated domains can be requested.
 */
export async function GET(request: NextRequest) {
  const domain = (request.nextUrl.searchParams.get("domain") ?? "").trim().toLowerCase();
  const requestedSize = Number(request.nextUrl.searchParams.get("size") ?? 128);
  const size = ALLOWED_SIZES.has(requestedSize) ? requestedSize : 128;

  if (!isValidDomain(domain)) {
    return Response.json({ error: "A valid company domain is required." }, { status: 400 });
  }

  const token = process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN;
  if (!token) {
    return Response.json({ error: "Logo service is not configured." }, { status: 503 });
  }

  const logoUrl = new URL(`https://img.logo.dev/${domain}`);
  logoUrl.searchParams.set("token", token);
  logoUrl.searchParams.set("size", String(size));
  logoUrl.searchParams.set("format", "png");
  logoUrl.searchParams.set("fallback", "monogram");

  try {
    const upstream = await fetch(logoUrl.toString(), {
      cache: "force-cache",
      next: { revalidate: LOGO_CACHE_SECONDS },
      headers: { Accept: "image/png,image/*;q=0.9,*/*;q=0.5" },
    });

    if (!upstream.ok || !upstream.body) {
      return new Response(null, {
        status: upstream.status || 502,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const headers = new Headers();
    headers.set("Content-Type", upstream.headers.get("content-type") || "image/png");
    headers.set("Cache-Control", CACHE_CONTROL);
    headers.set("X-Content-Type-Options", "nosniff");
    const etag = upstream.headers.get("etag");
    if (etag) headers.set("ETag", etag);

    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response(null, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
