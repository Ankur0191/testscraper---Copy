import { getTenantContext } from "@/lib/tenant/getTenantContext";
import {
  catalog,
  clean,
  safe,
  type AdIndex,
} from "@/components/marketing/catalog";

async function read(
  org: string,
  source: string,
  select: string,
  params: Record<string, string>,
) {
  const url = new URL("/rest/v1/rm_ads", process.env.NEXT_PUBLIC_SUPABASE_URL);
  url.search = new URLSearchParams({
    ...params,
    organization_id: "eq." + org,
    source: "eq." + source,
    select,
  }).toString();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw Error("Missing credentials");
  const res = await fetch(url, {
    headers: {
      apikey: key,
      ...(key.startsWith("sb_secret_")
        ? {}
        : { Authorization: "Bearer " + key }),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
  });
  if (!res.ok) throw Error("Inventory unavailable");
  return res.json();
}
const cache = new Map<string, { until: number; data: Promise<AdIndex[]> }>();
async function index(org: string, source: string) {
  const key = org + ":" + source,
    entry = cache.get(key);
  if (entry && entry.until > Date.now()) return entry.data;
  const data = (async () => {
    const rows: AdIndex[] = [];
    let cursor = "";
    for (;;) {
      const batch: (AdIndex & { image_url: string | null })[] = await read(
        org,
        source,
        "id,ad_id,image_url,competitor,advertiser,country,status,first_seen,last_seen,format:payload->>format,headline:payload->>headline,description:payload->>description,domain:payload->>domain",
        {
          order: "id.asc",
          limit: "1000",
          ...(cursor ? { id: "gt." + cursor } : {}),
        },
      );
      if (!batch.length) break;
      for (const { image_url, ...row } of batch)
        rows.push({
          ...row,
          hasPreview: !!image_url,
          headline: clean(row.headline),
          description: clean(row.description).slice(0, 1800),
        });
      cursor = batch[batch.length - 1].id;
    }
    return rows;
  })();
  if (cache.size >= 12) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: Date.now() + 60000, data });
  try {
    return await data;
  } catch (e) {
    cache.delete(key);
    throw e;
  }
}
export async function GET(request: Request) {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || serverUser?.member?.organizationId !== tenant.id)
    return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams,
    source = params.get("source");
  if (source !== "google" && source !== "meta")
    return new Response(null, { status: 400 });
  try {
    const data = catalog(await index(tenant.id, source), params);
    const ids = data.items.map((a) => a.id);
    const details: { id: string; payload: Record<string, unknown> }[] =
      ids.length
        ? await read(tenant.id, source, "id,payload", {
            id: "in.(" + ids.join(",") + ")",
          })
        : [];
    const items = data.items.map((row) => {
      const p = details.find((d) => d.id === row.id)?.payload ?? {};
      return {
        ...row,
        image_url: safe(p.image_url),
        video_url: safe(p.video_url),
        landing_url: safe(p.landing_url),
        source_url: safe(p.source_url),
        cta: clean(p.cta),
        match: clean(p.match),
        started_on: clean(p.started_on),
        ended_on: clean(p.ended_on),
        first_shown: clean(p.first_shown),
        last_shown: clean(p.last_shown),
        platforms: Array.isArray(p.platforms) ? p.platforms.map(clean) : [],
      };
    });
    return Response.json(
      { ...data, items },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      { error: "Unable to load advertising records." },
      { status: 503 },
    );
  }
}
