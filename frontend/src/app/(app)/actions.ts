"use server";

import { createServiceRoleClient } from "@/lib/supabase/server";
import type { HiringJobRow, TechnologyAssetRow, TechnologyObservationRow, TechnologyDetectionRow, CompetitorRow, TechnologyIntelligenceFindingRow, IndustrialFacilityRow, IndustrialEquipmentInventoryRow } from "@/lib/supabase/types";
import { getActualHiringLocation, getHiringJobsForCompetitor, type HiringJobDisplay } from "@/lib/supabase/queries/hiring";
import { updateTag } from "next/cache";
import { getTenantContext } from "@/lib/tenant/getTenantContext";
import {
  fetchDashboardDataForOrganization,
  getDashboardDataCacheTag,
} from "@/lib/intelligence/dashboardData";

// Privileged dashboard reads are only run after the active host tenant and
// authenticated user's organization membership have been verified.

const HIRING_MARKET_SELECT =
  "id, organization_id, competitor_id, source_type, external_job_id, title, canonical_url, company_name, company_verified, location, posted_text, posted_at, applicant_count, employment_type, work_arrangement, first_seen_at, last_seen_at, last_changed_at, is_active, raw_data, created_at, updated_at";

async function requireHiringWorkspace() {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || !serverUser || serverUser.member?.organizationId !== tenant.id) {
    throw new Error("You do not have access to the active workspace.");
  }
  return tenant;
}

export async function fetchAllHiringJobs(): Promise<HiringJobRow[]> {
  const tenant = await requireHiringWorkspace();
  const supabase = await createServiceRoleClient();
  const rows: HiringJobRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("hiring_jobs")
      .select(HIRING_MARKET_SELECT)
      .eq("organization_id", tenant.id)
      .eq("is_active", true)
      .order("company_name", { ascending: true })
      .order("first_seen_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as unknown as HiringJobRow[];
    rows.push(...page.map(row => ({ ...row, location: getActualHiringLocation(row), description: null, raw_data: null })));
    if (page.length < pageSize) break;
  }
  return rows;
}

/** Workspace-authorized competitor hiring feed for the individual profile. */
export async function fetchHiringJobsForCompetitor(competitorId: string): Promise<HiringJobDisplay[]> {
  const tenant = await requireHiringWorkspace();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(competitorId)) {
    throw new Error("A valid competitor ID is required.");
  }
  const supabase = await createServiceRoleClient();
  const { data: competitor, error: competitorError } = await supabase
    .from("competitors")
    .select("id")
    .eq("organization_id", tenant.id)
    .eq("id", competitorId)
    .maybeSingle();
  if (competitorError) throw new Error(competitorError.message);
  if (!competitor) throw new Error("Competitor not found in this workspace.");
  const result = await getHiringJobsForCompetitor(supabase, tenant.id, competitorId, { activeOnly: true });
  if (result.error) throw new Error(result.error);
  return result.data;
}

export async function fetchAllTechnologyData() {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || !serverUser || serverUser.member?.organizationId !== tenant.id) {
    throw new Error("You do not have access to the active workspace.");
  }

  const supabase = await createServiceRoleClient();
  const organizationId = tenant.id;

  const [{ data: assets, error: aErr }, { data: competitorData, error: cErr }] = await Promise.all([
    supabase
      .from("technology_assets")
      .select("*")
      .eq("organization_id", organizationId)
      .order("hostname"),
    supabase
      .from("competitors")
      .select("id, name, domain, description, is_tracked, status")
      .eq("organization_id", organizationId)
      .order("name"),
  ]);

  if (aErr) throw new Error(aErr.message);
  if (cErr) throw new Error(cErr.message);

  const assetsList = (assets as TechnologyAssetRow[] | null) ?? [];
  const competitors = (competitorData ?? []) as Pick<CompetitorRow, "id" | "name" | "domain" | "description" | "is_tracked" | "status">[];
  if (assetsList.length === 0) {
    return { assets: [], obs: [], dets: [], competitors };
  }

  const assetIds = assetsList.map((asset) => asset.id);
  const chunkArray = <T,>(arr: T[], size: number): T[][] =>
    Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, (i + 1) * size));

  // Keep the number of in-flight requests bounded. Sequential network round-trips
  // for each ID chunk made this page wait tens of seconds from the Vercel region.
  const readChunks = async <T,>(
    chunks: string[][],
    readChunk: (chunk: string[]) => Promise<T[]>,
  ): Promise<T[]> => {
    if (chunks.length === 0) return [];
    const output: T[][] = new Array(chunks.length);
    let nextIndex = 0;
    const workerCount = Math.min(8, chunks.length);

    await Promise.all(Array.from({ length: workerCount }, async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= chunks.length) return;
        const chunk = chunks[index];
        if (!chunk) continue;
        output[index] = await readChunk(chunk);
      }
    }));

    return output.flat();
  };

  // Read workspace observations in bounded batches and page them explicitly so
  // PostgREST's per-request row limit cannot silently drop observations.
  const allObs = await readChunks<TechnologyObservationRow>(
    chunkArray(assetIds, 50),
    async (chunk) => {
      const rows: TechnologyObservationRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("technology_observations")
          .select("id, asset_id, scan_id, observed_at, reachable, scheme, requested_url, final_url, status_code, content_type, content_length, server, powered_by, response_time_ms, body_truncated, observation_json, fingerprint_hash, created_at")
          .in("asset_id", chunk)
          .order("observed_at", { ascending: false })
          .range(from, from + 999);
        if (error) throw new Error(error.message);
        const page = (data ?? []) as TechnologyObservationRow[];
        rows.push(...page);
        if (page.length < 1000) break;
      }
      return rows;
    },
  );

  // The terminal only displays detections for each asset's most recent
  // observation. Select those observations here instead of downloading history
  // and discarding it in the browser.
  const latestObservationByAsset = new Map<string, TechnologyObservationRow>();
  for (const observation of allObs) {
    const current = latestObservationByAsset.get(observation.asset_id);
    if (!current || new Date(observation.observed_at).getTime() > new Date(current.observed_at).getTime()) {
      latestObservationByAsset.set(observation.asset_id, observation);
    }
  }
  const latestObservations = Array.from(latestObservationByAsset.values());
  const latestObservationIds = latestObservations.map((observation) => observation.id);

  const detections = await readChunks<TechnologyDetectionRow>(
    chunkArray(latestObservationIds, 50),
    async (chunk) => {
      const rows: TechnologyDetectionRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("technology_detections")
          .select("*")
          .in("observation_id", chunk)
          .order("confidence", { ascending: false })
          .range(from, from + 999);
        if (error) throw new Error(error.message);
        const page = (data ?? []) as TechnologyDetectionRow[];
        rows.push(...page);
        if (page.length < 1000) break;
      }
      return rows;
    },
  );

  return { assets: assetsList, obs: latestObservations, dets: detections, competitors };
}

/** Workspace-scoped industrial and cross-pillar signal records for the intelligence terminal. */
export async function fetchPillarIntelligenceData() {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || !serverUser || serverUser.member?.organizationId !== tenant.id) {
    throw new Error("You do not have access to the active workspace.");
  }

  const supabase = await createServiceRoleClient();
  const organizationId = tenant.id;
  const [findingsResult, facilitiesResult, equipmentResult] = await Promise.all([
    supabase
      .from("technology_intelligence_findings")
      .select("*")
      .eq("organization_id", organizationId)
      .order("observed_at", { ascending: false })
      .limit(2000),
    supabase
      .from("industrial_facilities")
      .select("*")
      .eq("organization_id", organizationId)
      .order("last_seen_at", { ascending: false })
      .limit(2000),
    supabase
      .from("industrial_equipment_inventory")
      .select("*")
      .eq("organization_id", organizationId)
      .order("last_seen_at", { ascending: false })
      .limit(2000),
  ]);

  if (findingsResult.error) throw new Error(findingsResult.error.message);
  if (facilitiesResult.error) throw new Error(facilitiesResult.error.message);
  if (equipmentResult.error) throw new Error(equipmentResult.error.message);

  return {
    findings: (findingsResult.data ?? []) as TechnologyIntelligenceFindingRow[],
    facilities: (facilitiesResult.data ?? []) as IndustrialFacilityRow[],
    equipment: (equipmentResult.data ?? []) as IndustrialEquipmentInventoryRow[],
  };
}



/**
 * Compatibility read for the News & Developments page. It uses the same
 * authenticated workspace scoping as the CEO dashboard; developments do not
 * carry organization_id, so the shared server query limits rows to that
 * workspace's competitor identifiers.
 */
export async function fetchAllDevelopments() {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || !serverUser || serverUser.member?.organizationId !== tenant.id) {
    throw new Error("You do not have access to the active workspace.");
  }

  const data = await fetchDashboardDataForOrganization(tenant.id);
  return data.developments;
}

/**
 * Client-triggered background refresh. The organization is resolved from the
 * request hostname and the authenticated membership; the client never supplies
 * an organization ID. Fresh rows invalidate only that organization's cache.
 */
export async function refreshDashboardData() {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || !serverUser || serverUser.member?.organizationId !== tenant.id) {
    throw new Error("You do not have access to the active workspace.");
  }

  const data = await fetchDashboardDataForOrganization(tenant.id);
  updateTag(getDashboardDataCacheTag(tenant.id));
  return data;
}


export type CompetitorSocialData = {
  profiles: Array<Record<string, unknown>>;
  posts: Array<Record<string, unknown>>;
};

/** Workspace-scoped social records for the individual competitor profile. */
export async function fetchCompetitorSocialData(competitorId: string): Promise<CompetitorSocialData> {
  const { tenant, serverUser } = await getTenantContext();
  if (!tenant || !serverUser || serverUser.member?.organizationId !== tenant.id) {
    throw new Error("You do not have access to the active workspace.");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(competitorId)) {
    throw new Error("A valid competitor ID is required.");
  }

  const supabase = await createServiceRoleClient() as any;
  const [competitorResult, profilesResult, postsResult] = await Promise.all([
    supabase.from("competitors").select("id").eq("organization_id", tenant.id).eq("id", competitorId).maybeSingle(),
    supabase.from("social_profiles").select("id, platform, handle, profile_url, account_scope, verification_status, verification_notes, is_enabled, last_verified_at").eq("organization_id", tenant.id).eq("competitor_id", competitorId).order("last_verified_at", { ascending: false }).limit(50),
    supabase.from("social_posts").select("id, platform, external_id, author_username, post_url, post_text, published_at, collected_at, public_metrics, source_kind, post_type, is_thread_reply, tracked_handle").eq("organization_id", tenant.id).eq("competitor_id", competitorId).order("published_at", { ascending: false }).limit(200),
  ]);

  if (competitorResult.error) throw new Error(competitorResult.error.message);
  if (!competitorResult.data) throw new Error("Competitor not found in this workspace.");
  if (profilesResult.error) throw new Error(profilesResult.error.message);
  if (postsResult.error) throw new Error(postsResult.error.message);

  return {
    profiles: (profilesResult.data ?? []) as Array<Record<string, unknown>>,
    posts: (postsResult.data ?? []) as Array<Record<string, unknown>>,
  };
}
