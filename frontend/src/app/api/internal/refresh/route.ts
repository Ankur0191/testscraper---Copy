import { createHmac, timingSafeEqual } from "node:crypto";
import { getAds } from "@/lib/marketingCache";
export const maxDuration = 120;
export async function POST(req: Request) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const org = req.headers.get("x-org") || "",
    ts = Number(req.headers.get("x-time"));
  if (
    !key ||
    !Number.isSafeInteger(ts) ||
    Math.abs(Date.now() / 1000 - ts) > 180 ||
    !/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(
      org,
    )
  )
    return new Response(null, { status: 403 });
  const sign = (task: string) =>
    createHmac("sha256", key)
      .update(task + ":" + org + ":" + ts)
      .digest("hex");
  const provided = Buffer.from(req.headers.get("x-signature") || "", "hex");
  if (
    provided.length !== 32 ||
    !timingSafeEqual(provided, Buffer.from(sign("rm-warm-v1"), "hex"))
  )
    return new Response(null, { status: 403 });
  const base = process.env.NEXT_PUBLIC_RIVALMAP_AI_API_URL?.trim().replace(
    /\/+$/,
    "",
  );
  const { createPrivateKey, sign: signMessage } = await import("node:crypto");
  const seed = createHmac("sha256", key)
    .update("rivalmap-tic-alert-worker-ed25519-v1")
    .digest();
  const privateKey = createPrivateKey({
    key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]),
    format: "der",
    type: "pkcs8",
  });
  const proof = signMessage(null, Buffer.from("rm-alerts-v1:" + org + ":" + ts), privateKey);
  const [google, meta, alerts] = await Promise.allSettled([
    getAds(org, "google", new URLSearchParams(), true),
    getAds(org, "meta", new URLSearchParams(), true),
    (async () => {
      if (!base?.startsWith("https://")) throw Error();
      const res = await fetch(
        base +
          "/briefings/refresh-alerts?organization_id=" +
          org +
          "&timestamp=" +
          ts,
        {
          method: "POST",
          redirect: "error",
          headers: { Authorization: "Bearer " + proof.toString("hex") },
        },
      );
      if (!res.ok) return "HTTP " + res.status;
      return Number((await res.json()).classified);
    })(),
  ]);
  const result = {
    google: google.status === "fulfilled" ? google.value.total : null,
    meta: meta.status === "fulfilled" ? meta.value.total : null,
    classified: alerts.status === "fulfilled" ? alerts.value : null,
  };
  return Response.json(result, {
    status: Object.values(result).every(Number.isFinite) ? 200 : 502,
  });
}
