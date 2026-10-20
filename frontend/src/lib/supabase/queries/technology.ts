/**
 * Supabase Data Access Layer — Technology Intelligence
 *
 * Queries technology_assets + technology_observations + technology_detections
 * to build a tech stack picture per competitor.
 *
 * NOTE: Uses explicit type casts because Supabase's TypeScript inference
 * can return `never` for partial-select queries. We cast to our own Row types.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  TechnologyAssetRow,
  TechnologyObservationRow,
  TechnologyDetectionRow,
  TechnologyChangeEventRow,
} from "@/lib/supabase/types";

type SB = SupabaseClient<Database>;

export type TechStackEntry = {
  technology: string;
  category: string;
  vendor: string | null;
  version: string | null;
  confidence: number;
  hostname: string;
  environment: string | null;
  firstSeen: string | null;
  lastSeen: string | null;
  isNew: boolean;
  isRemoved: boolean;
};

export type TechSummary = {
  competitorId: string;
  totalTechnologies: number;
  categoryCounts: Record<string, number>;
  recentChanges: number;
  assets: TechnologyAssetRow[];
  stack: TechStackEntry[];
  changeEvents: TechnologyChangeEventRow[];
};

type ObsPartial = Pick<TechnologyObservationRow, "id" | "asset_id" | "observed_at" | "reachable">;

/**
 * Fetch full technology stack for a competitor.
 */
export async function getTechStackForCompetitor(
  supabase: SB,
  organizationId: string,
  competitorId: string
): Promise<{ data: TechSummary | null; error: string | null }> {
  // 1. Get assets
  const { data: rawAssets, error: assetErr } = await supabase
    .from("technology_assets")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("competitor_id", competitorId)
    .eq("is_active", true);

  if (assetErr) return { data: null, error: assetErr.message };
  const assets = (rawAssets as TechnologyAssetRow[] | null) ?? [];
  if (assets.length === 0) return { data: null, error: null };

  const assetIds = assets.map(a => a.id);
  const assetMap = new Map<string, TechnologyAssetRow>(assets.map(a => [a.id, a]));

  // 2. Get recent observations per asset
  const { data: rawObs, error: obsErr } = await supabase
    .from("technology_observations")
    .select("id, asset_id, observed_at, reachable")
    .in("asset_id", assetIds)
    .eq("reachable", true)
    .order("observed_at", { ascending: false })
    .limit(assetIds.length * 5);

  if (obsErr) return { data: null, error: obsErr.message };
  const observations = (rawObs as ObsPartial[] | null) ?? [];

  // Get latest observation id per asset
  const latestObsIdByAsset = new Map<string, string>();
  const obsIdToAssetId = new Map<string, string>();
  for (const obs of observations) {
    obsIdToAssetId.set(obs.id, obs.asset_id);
    if (!latestObsIdByAsset.has(obs.asset_id)) {
      latestObsIdByAsset.set(obs.asset_id, obs.id);
    }
  }

  const latestObsIds = [...latestObsIdByAsset.values()];
  if (latestObsIds.length === 0) return { data: null, error: null };

  // 3. Get detections for the latest observations
  const { data: rawDets, error: detErr } = await supabase
    .from("technology_detections")
    .select("*")
    .in("observation_id", latestObsIds)
    .order("confidence", { ascending: false });

  if (detErr) return { data: null, error: detErr.message };
  const detections = (rawDets as TechnologyDetectionRow[] | null) ?? [];

  // 4. Get recent change events (last 30 days)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rawChanges } = await supabase
    .from("technology_change_events")
    .select("*")
    .in("asset_id", assetIds)
    .gte("detected_at", thirtyDaysAgo)
    .order("detected_at", { ascending: false });
  const changes = (rawChanges as TechnologyChangeEventRow[] | null) ?? [];

  // Build tech stack — deduplicate by technology+category, keep highest confidence
  const stackMap = new Map<string, TechStackEntry>();

  for (const det of detections) {
    const assetId = obsIdToAssetId.get(det.observation_id);
    const asset = assetId ? assetMap.get(assetId) : undefined;
    const key = `${det.technology}::${det.category}`;
    const existing = stackMap.get(key);

    if (!existing || existing.confidence < det.confidence) {
      stackMap.set(key, {
        technology: det.technology,
        category: det.category,
        vendor: det.vendor,
        version: det.version,
        confidence: det.confidence,
        hostname: asset?.hostname ?? "unknown",
        environment: asset?.environment ?? null,
        firstSeen: asset?.first_seen_at ?? null,
        lastSeen: asset?.last_seen_at ?? null,
        isNew: asset?.first_seen_at
          ? new Date(asset.first_seen_at).getTime() > Date.now() - 30 * 24 * 60 * 60 * 1000
          : false,
        isRemoved: false,
      });
    }
  }

  // Add recently-removed technologies from change events
  for (const change of changes) {
    if (change.change_type === "removed") {
      const asset = assetMap.get(change.asset_id);
      const key = `${change.technology}::removed`;
      if (!stackMap.has(key)) {
        const currentVal = change.current_value as Record<string, unknown> | null;
        stackMap.set(key, {
          technology: change.technology,
          category: (currentVal?.category as string) ?? "Unknown",
          vendor: null,
          version: null,
          confidence: 1,
          hostname: asset?.hostname ?? "unknown",
          environment: null,
          firstSeen: null,
          lastSeen: null,
          isNew: false,
          isRemoved: true,
        });
      }
    }
  }

  const stack = [...stackMap.values()].sort((a, b) => b.confidence - a.confidence);

  const categoryCounts: Record<string, number> = {};
  stack.filter(s => !s.isRemoved).forEach(s => {
    categoryCounts[s.category] = (categoryCounts[s.category] ?? 0) + 1;
  });

  return {
    data: {
      competitorId,
      totalTechnologies: stack.filter(s => !s.isRemoved).length,
      categoryCounts,
      recentChanges: changes.length,
      assets,
      stack,
      changeEvents: changes,
    },
    error: null,
  };
}

/**
 * Lightweight: get asset counts per competitor for the org.
 */
export async function getTechSummaryForOrg(
  supabase: SB,
  organizationId: string
): Promise<{ data: Record<string, { assetCount: number; lastSeen: string | null }>; error: string | null }> {
  const { data: rawData, error } = await supabase
    .from("technology_assets")
    .select("competitor_id, last_seen_at")
    .eq("organization_id", organizationId)
    .eq("is_active", true);

  if (error) return { data: {}, error: error.message };

  type AssetPartial = { competitor_id: string; last_seen_at: string };
  const rows = (rawData as AssetPartial[] | null) ?? [];

  const result: Record<string, { assetCount: number; lastSeen: string | null }> = {};
  for (const row of rows) {
    if (!result[row.competitor_id]) {
      result[row.competitor_id] = { assetCount: 0, lastSeen: null };
    }
    result[row.competitor_id].assetCount += 1;
    if (!result[row.competitor_id].lastSeen || row.last_seen_at > result[row.competitor_id].lastSeen!) {
      result[row.competitor_id].lastSeen = row.last_seen_at;
    }
  }

  return { data: result, error: null };
}
