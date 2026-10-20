"use server";

import { createServiceRoleClient } from "@/lib/supabase/server";
import { getServerUser } from "@/lib/auth/getServerUser";
import { resolveTenant } from "@/lib/tenant/resolveTenant";
import type {
  CompetitorRow,
  HiringJobRow,
  TechnologyAssetRow,
  TechnologyObservationRow,
  TechnologyDetectionRow,
  DevelopmentRow,
  IntelligenceNotificationRow,
} from "@/lib/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type IndustrialFacility = {
  id: string;
  organization_id: string;
  competitor_id: string;
  canonical_name: string;
  normalized_name: string;
  facility_key: string;
  facility_type: string;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  source_url: string | null;
  source_title: string | null;
  source_domain: string | null;
  confidence: number;
  discovery_status: string;
  last_verified_at: string | null;
  first_seen_at: string;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
};

type IndustrialEquipment = {
  id: string;
  organization_id: string;
  competitor_id: string;
  facility_id: string | null;
  equipment_name: string;
  normalized_name: string;
  category: string;
  manufacturer: string | null;
  model: string | null;
  quantity: number | null;
  relationship: string;
  inventory_status: string;
  confidence: number;
  first_seen_at: string;
  last_seen_at: string;
  last_verified_at: string | null;
  reviewer_notes: string | null;
  created_at: string;
  updated_at: string;
};

type NotificationWithCompany = IntelligenceNotificationRow & {
  competitor_name: string | null;
  competitor_domain: string | null;
};

async function getWorkspaceClient() {
  const tenant = await resolveTenant();
  if (!tenant) {
    throw new Error("RivalMap could not resolve this workspace from the current domain.");
  }

  // A signed-in session is required before using the server-only service key.
  const user = await getServerUser(tenant.id);
  if (!user) {
    throw new Error("Your session has expired. Sign in again to load workspace intelligence.");
  }

  const supabase = await createServiceRoleClient();
  return { tenant, user, supabase };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * All datasets on this page are explicitly scoped to the resolved workspace.
 * Never accept organization_id from the browser for service-role queries.
 */
export async function fetchAllTechnologyData() {
  const { tenant, supabase } = await getWorkspaceClient();

  const { data: competitors, error: competitorsError } = await supabase
    .from("competitors")
    .select("id, name, domain, is_tracked, status")
    .eq("organization_id", tenant.id)
    .order("name");

  if (competitorsError) throw new Error("Could not load competitor universe: " + competitorsError.message);
  const competitorRows = (competitors ?? []) as Pick<CompetitorRow, "id" | "name" | "domain" | "is_tracked" | "status">[];

  // Page through the tenant's assets because Supabase may cap a single response at 1,000 rows.
  const assets: TechnologyAssetRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("technology_assets")
      .select("*")
      .eq("organization_id", tenant.id)
      .order("hostname")
      .range(offset, offset + 999);

    if (error) throw new Error("Could not load digital assets: " + error.message);
    const page = (data ?? []) as TechnologyAssetRow[];
    assets.push(...page);
    if (page.length < 1000) break;
  }

  const assetIds = assets.map((asset) => asset.id);
  let observations: TechnologyObservationRow[] = [];
  for (const chunk of chunkArray(assetIds, 25)) {
    const { data, error } = await supabase
      .from("technology_observations")
      .select("id, asset_id, scan_id, observed_at, reachable, scheme, requested_url, final_url, status_code, content_type, content_length, server, powered_by, response_time_ms, body_truncated, observation_json, fingerprint_hash, created_at")
      .in("asset_id", chunk)
      .order("observed_at", { ascending: false })
      .range(0, 4999);

    if (error) throw new Error("Could not load digital observations: " + error.message);
    observations.push(...((data ?? []) as TechnologyObservationRow[]));
  }

  const observationIds = observations.map((observation) => observation.id);
  let detections: TechnologyDetectionRow[] = [];
  for (const chunk of chunkArray(observationIds, 50)) {
    const { data, error } = await supabase
      .from("technology_detections")
      .select("*")
      .in("observation_id", chunk)
      .order("confidence", { ascending: false })
      .range(0, 4999);

    if (error) throw new Error("Could not load technology detections: " + error.message);
    detections.push(...((data ?? []) as TechnologyDetectionRow[]));
  }

  // Industrial sources use their own pillar and tables; keep their rows separate from digital detections.
  const untypedSupabase = supabase as unknown as SupabaseClient;
  const [facilityResult, equipmentResult] = await Promise.all([
    untypedSupabase
      .from("industrial_facilities")
      .select("*")
      .eq("organization_id", tenant.id)
      .order("first_seen_at", { ascending: false })
      .limit(2000),
    untypedSupabase
      .from("industrial_equipment_inventory")
      .select("*")
      .eq("organization_id", tenant.id)
      .order("first_seen_at", { ascending: false })
      .limit(2000),
  ]);

  if (facilityResult.error) throw new Error("Could not load industrial facilities: " + facilityResult.error.message);
  if (equipmentResult.error) throw new Error("Could not load industrial equipment: " + equipmentResult.error.message);

  return {
    organization: { id: tenant.id, name: tenant.name, slug: tenant.slug },
    competitors: competitorRows,
    assets,
    obs: observations,
    dets: detections,
    facilities: (facilityResult.data ?? []) as IndustrialFacility[],
    equipment: (equipmentResult.data ?? []) as IndustrialEquipment[],
  };
}

/** Server-side notification read; browser RLS membership is not assumed for this feed. */
export async function fetchIntelligenceNotifications() {
  const { tenant, supabase } = await getWorkspaceClient();

  // Pull each pillar separately so a burst of industrial discoveries cannot hide
  // digital signals from the Digital filter. All queries are scoped server-side.
  const [digitalResult, industrialResult, operationalResult, unreadResult, competitorResult] = await Promise.all([
    supabase
      .from("intelligence_notifications")
      .select("*")
      .eq("organization_id", tenant.id)
      .eq("pillar", "digital")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("intelligence_notifications")
      .select("*")
      .eq("organization_id", tenant.id)
      .eq("pillar", "industrial")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("intelligence_notifications")
      .select("*")
      .eq("organization_id", tenant.id)
      .eq("pillar", "operational")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("intelligence_notifications")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", tenant.id)
      .eq("is_new", true),
    supabase
      .from("competitors")
      .select("id, name, domain")
      .eq("organization_id", tenant.id),
  ]);

  const errors = [
    digitalResult.error,
    industrialResult.error,
    operationalResult.error,
    unreadResult.error,
    competitorResult.error,
  ].filter(Boolean);
  if (errors.length) {
    throw new Error("Supabase could not load intelligence signals: " + errors.map((error) => error?.message).join("; "));
  }

  const competitorMap = new Map(
    (competitorResult.data ?? []).map((company) => [company.id, company])
  );
  const rows = [
    ...((digitalResult.data ?? []) as IntelligenceNotificationRow[]),
    ...((industrialResult.data ?? []) as IntelligenceNotificationRow[]),
    ...((operationalResult.data ?? []) as IntelligenceNotificationRow[]),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const notifications: NotificationWithCompany[] = rows.map((row) => {
    const company = competitorMap.get(row.competitor_id);
    return {
      ...row,
      competitor_name: company?.name ?? null,
      competitor_domain: company?.domain ?? null,
    };
  });

  return {
    notifications,
    unreadCount: unreadResult.count ?? notifications.filter((item) => item.is_new).length,
    checkedAt: new Date().toISOString(),
    workspaceName: tenant.name,
  };
}

export async function markIntelligenceNotificationRead(id?: string, all = false) {
  const { tenant, supabase } = await getWorkspaceClient();
  if (!all && !id) throw new Error("A notification ID is required.");

  let query = supabase
    .from("intelligence_notifications")
    .update({ is_new: false, read_at: new Date().toISOString() })
    .eq("organization_id", tenant.id)
    .eq("is_new", true);

  if (!all && id) query = query.eq("id", id);
  const { error } = await query;
  if (error) throw new Error("Could not update notification read state: " + error.message);
  return { success: true };
}

// The following legacy data actions remain available to their existing screens.
export async function fetchAllHiringJobs() {
  const { supabase } = await getWorkspaceClient();
  const { data, error } = await supabase
    .from("hiring_jobs")
    .select("*")
    .order("company_name", { ascending: true })
    .order("first_seen_at", { ascending: false })
    .limit(1000);

  if (error) throw new Error(error.message);
  return data as HiringJobRow[];
}

export async function fetchAllDevelopments() {
  const { supabase } = await getWorkspaceClient();
  const { data, error } = await supabase
    .from("developments")
    .select("*")
    .order("published_at", { ascending: false })
    .limit(2000);

  if (error) throw new Error(error.message);
  return data as DevelopmentRow[];
}
