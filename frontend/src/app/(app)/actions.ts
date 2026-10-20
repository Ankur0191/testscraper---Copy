"use server";

import { createServiceRoleClient } from "@/lib/supabase/server";
import type { HiringJobRow, TechnologyAssetRow, TechnologyObservationRow, TechnologyDetectionRow, DevelopmentRow } from "@/lib/supabase/types";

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
  const supabase = await createServiceRoleClient();
  
  // 1. Get all assets
  const { data: assets, error: aErr } = await supabase
    .from("technology_assets")
    .select("*")
    .order("hostname");

  if (aErr) throw new Error(aErr.message);
  const assetsList = (assets as TechnologyAssetRow[] | null) ?? [];
  if (assetsList.length === 0) return { assets: [], obs: [], dets: [] };

  const assetIds = assetsList.map(a => a.id);

  // Helper function to chunk arrays
  const chunkArray = <T,>(arr: T[], size: number): T[][] => 
    Array.from({ length: Math.ceil(arr.length / size) }, (v, i) =>
      arr.slice(i * size, i * size + size)
    );

  // 2. Get most recent observations per asset in chunks to avoid 400 Bad Request URL limits
  let allObs: TechnologyObservationRow[] = [];
  const assetIdChunks = chunkArray(assetIds, 50);
  
  for (const chunk of assetIdChunks) {
    const { data: obsChunk, error: oErr } = await supabase
      .from("technology_observations")
      .select("id, asset_id, observed_at, reachable")
      .in("asset_id", chunk)
      .order("observed_at", { ascending: false });
    
    if (oErr) throw new Error(oErr.message);
    if (obsChunk) {
      allObs = allObs.concat(obsChunk as TechnologyObservationRow[]);
    }
  }

  const obsIds = allObs.map(o => o.id);
  
  // 3. Get detections in chunks
  let dets: TechnologyDetectionRow[] = [];
  if (obsIds.length > 0) {
    const obsIdChunks = chunkArray(obsIds, 50);
    for (const chunk of obsIdChunks) {
      const { data: dData, error: dErr } = await supabase
        .from("technology_detections")
        .select("*")
        .in("observation_id", chunk)
        .order("confidence", { ascending: false });
        
      if (dErr) throw new Error(dErr.message);
      if (dData) dets = dets.concat(dData as TechnologyDetectionRow[]);
    }
  }

  return {
    assets: assetsList,
    obs: allObs,
    dets: dets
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
