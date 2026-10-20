"use server";

import { createServiceRoleClient } from "@/lib/supabase/server";
import type { HiringJobRow, TechnologyAssetRow, TechnologyObservationRow, TechnologyDetectionRow, DevelopmentRow, CompetitorRow, TechnologyIntelligenceFindingRow, IndustrialFacilityRow, IndustrialEquipmentInventoryRow } from "@/lib/supabase/types";
import { resolveTenant } from "@/lib/tenant/resolveTenant";

// These actions use the Service Role key to bypass RLS, ensuring we can fetch 
// all data across all mock organizations for demonstration purposes.

export async function fetchAllHiringJobs() {
  const supabase = await createServiceRoleClient();
  const { data, error } = await supabase
    .from("hiring_jobs")
    .select("*")
    .order("company_name", { ascending: true })
    .order("first_seen_at", { ascending: false })
    .limit(1000);
  
  if (error) throw new Error(error.message);
  return data as HiringJobRow[];
}

export async function fetchAllTechnologyData() {
  const tenant = await resolveTenant();
  if (!tenant) {
    throw new Error("Could not resolve the active workspace. Check the domain-to-workspace configuration.");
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

  // Observations are fetched only for assets in this workspace, in small chunks to avoid URL limits.
  let allObs: TechnologyObservationRow[] = [];
  for (const chunk of chunkArray(assetIds, 50)) {
    const { data, error } = await supabase
      .from("technology_observations")
      .select("id, asset_id, scan_id, observed_at, reachable, scheme, requested_url, final_url, status_code, content_type, content_length, server, powered_by, response_time_ms, body_truncated, observation_json, fingerprint_hash, created_at")
      .in("asset_id", chunk)
      .order("observed_at", { ascending: false });
    if (error) throw new Error(error.message);
    if (data) allObs = allObs.concat(data as TechnologyObservationRow[]);
  }

  const observationIds = allObs.map((observation) => observation.id);
  let detections: TechnologyDetectionRow[] = [];
  for (const chunk of chunkArray(observationIds, 50)) {
    const { data, error } = await supabase
      .from("technology_detections")
      .select("*")
      .in("observation_id", chunk)
      .order("confidence", { ascending: false });
    if (error) throw new Error(error.message);
    if (data) detections = detections.concat(data as TechnologyDetectionRow[]);
  }

  return { assets: assetsList, obs: allObs, dets: detections, competitors };
}

/** Workspace-scoped industrial and cross-pillar signal records for the intelligence terminal. */
export async function fetchPillarIntelligenceData() {
  const tenant = await resolveTenant();
  if (!tenant) {
    throw new Error("Could not resolve the active workspace. Check the domain-to-workspace configuration.");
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

export async function fetchAllDevelopments() {
  const supabase = await createServiceRoleClient();
  const { data, error } = await supabase
    .from("developments")
    .select("*")
    .order("published_at", { ascending: false })
    .limit(2000);
  
  if (error) throw new Error(error.message);
  return data as DevelopmentRow[];
}
