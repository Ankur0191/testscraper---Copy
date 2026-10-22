/**
 * Supabase Data Access Layer — Hiring Intelligence
 *
 * Queries hiring_jobs (has organization_id + competitor_id).
 * Groups by competitor and provides summary stats.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, HiringJobRow, HiringTargetRow } from "@/lib/supabase/types";

type SB = SupabaseClient<Database>;

export type { HiringJobRow };

export type HiringJobDisplay = {
  id: string;
  title: string;
  location: string | null;
  employmentType: string | null;
  workArrangement: string | null;
  postedAt: string | null;
  postedText: string | null;
  applicantCount: number | null;
  canonicalUrl: string | null;
  companyName: string | null;
  sourceType: string;
  isActive: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
};

export type HiringSummary = {
  competitorId: string;
  totalActive: number;
  newLast7Days: number;
  newLast30Days: number;
  topLocations: string[];
  topRoles: string[];
  lastCrawledAt: string | null;
  jobs: HiringJobDisplay[];
};

function toDisplay(row: HiringJobRow): HiringJobDisplay {
  return {
    id: row.id,
    title: row.title,
    location: row.location,
    employmentType: row.employment_type,
    workArrangement: row.work_arrangement,
    postedAt: row.posted_at,
    postedText: row.posted_text,
    applicantCount: row.applicant_count,
    canonicalUrl: row.canonical_url,
    companyName: row.company_name,
    sourceType: row.source_type,
    isActive: row.is_active,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
  };
}

/**
 * Fetch all active hiring jobs for a single competitor.
 */
export async function getHiringJobsForCompetitor(
  supabase: SB,
  organizationId: string,
  competitorId: string,
  options: { activeOnly?: boolean; limit?: number } = {}
): Promise<{ data: HiringJobDisplay[]; error: string | null }> {
  let query = supabase
    .from("hiring_jobs")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("competitor_id", competitorId)
    .order("first_seen_at", { ascending: false })
    .limit(options.limit ?? 200);

  if (options.activeOnly !== false) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error) return { data: [], error: error.message };
  return { data: (data ?? []).map(toDisplay), error: null };
}

/**
 * Fetch hiring jobs for ALL competitors in an org, grouped by competitor_id.
 */
export async function getAllHiringJobs(
  supabase: SB,
  organizationId: string,
  options: { activeOnly?: boolean; limit?: number } = {}
): Promise<{ data: HiringJobRow[]; error: string | null }> {
  let query = supabase
    .from("hiring_jobs")
    .select("*")
    .eq("organization_id", organizationId)
    .order("first_seen_at", { ascending: false })
    .limit(options.limit ?? 500);

  if (options.activeOnly !== false) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  return { data: data ?? [], error: error?.message ?? null };
}

/**
 * Build a summary of hiring activity for a competitor.
 */
export function buildHiringSummary(
  competitorId: string,
  jobs: HiringJobDisplay[],
  targets: HiringTargetRow[]
): HiringSummary {
  const now = Date.now();
  const day7 = now - 7 * 24 * 60 * 60 * 1000;
  const day30 = now - 30 * 24 * 60 * 60 * 1000;

  const newLast7Days = jobs.filter(j => j.firstSeenAt && new Date(j.firstSeenAt).getTime() > day7).length;
  const newLast30Days = jobs.filter(j => j.firstSeenAt && new Date(j.firstSeenAt).getTime() > day30).length;

  // Top locations
  const locationCounts = new Map<string, number>();
  jobs.forEach(j => {
    if (j.location) {
      locationCounts.set(j.location, (locationCounts.get(j.location) ?? 0) + 1);
    }
  });
  const topLocations = [...locationCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([loc]) => loc);

  // Top role keywords
  const roleCounts = new Map<string, number>();
  jobs.forEach(j => {
    const words = j.title.split(/[\s,/&-]+/).filter(w => w.length > 3);
    words.forEach(w => roleCounts.set(w, (roleCounts.get(w) ?? 0) + 1));
  });
  const topRoles = [...roleCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([role]) => role);

  const lastCrawledAt = targets
    .filter(t => t.competitor_id === competitorId && t.last_successful_crawl_at)
    .map(t => t.last_successful_crawl_at!)
    .sort()
    .pop() ?? null;

  return {
    competitorId,
    totalActive: jobs.filter(j => j.isActive).length,
    newLast7Days,
    newLast30Days,
    topLocations,
    topRoles,
    lastCrawledAt,
    jobs,
  };
}
