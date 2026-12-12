/**
 * Supabase Data Access Layer — Hiring Intelligence
 * All hiring reads are organization + competitor scoped and explicitly paged.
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

export type HiringAnalyticsJob = {
  id?: string;
  title: string;
  location: string | null;
  firstSeenAt: string;
  canonicalUrl?: string | null;
  companyName?: string | null;
  isActive?: boolean;
};
export type HiringLocationCount = { location: string; count: number };
export type HiringSeniorityCount = { level: string; count: number; sharePercent: number };

export type HiringAnalytics = {
  totalActive: number;
  newLast7Days: number;
  previous7Days: number;
  weeklyChangePercent: number | null;
  newLast30Days: number;
  previous30Days: number;
  monthlyChangePercent: number | null;
  topLocations: string[];
  topLocationCounts: HiringLocationCount[];
  seniorityBreakdown: HiringSeniorityCount[];
  dominantSeniority: string | null;
  leadershipRoleCount: number;
  leadershipRoles: HiringAnalyticsJob[];
  comparisonNote: string;
};

export type HiringSummary = HiringAnalytics & {
  competitorId: string;
  topRoles: string[];
  lastCrawledAt: string | null;
  jobs: HiringJobDisplay[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}
function cleanText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim().replace(/\s+/g, " ") : null;
}
function sameLocation(left: string, right: string): boolean {
  return left.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase()
    === right.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/** Suppress legacy LinkedIn search-filter values masquerading as job locations. */
export function getActualHiringLocation(input: {
  source_type?: unknown;
  location?: unknown;
  raw_data?: unknown;
}): string | null {
  const rowLocation = cleanText(input.location);
  const raw = asRecord(input.raw_data);
  const sourceType = String(input.source_type ?? "").toLocaleLowerCase();
  const extractedLocation = cleanText(raw?.location);
  const extractedConfidence = cleanText(raw?.location_confidence)?.toLocaleLowerCase();
  const searchedLocations: string[] = [];
  const oneSearch = cleanText(raw?.searched_location);
  if (oneSearch) searchedLocations.push(oneSearch);
  if (Array.isArray(raw?.searched_locations)) {
    for (const item of raw.searched_locations) {
      const value = cleanText(item);
      if (value) searchedLocations.push(value);
    }
  }
  const matchesSearchFilter = (value: string) =>
    searchedLocations.some(searched => sameLocation(value, searched));

  if (extractedLocation) {
    if (
      sourceType === "linkedin" &&
      matchesSearchFilter(extractedLocation) &&
      !["high", "medium", "verified_external", "structured_data"].includes(extractedConfidence ?? "")
    ) return null;
    return extractedLocation;
  }
  if (!rowLocation) return null;
  if (sourceType !== "linkedin") return rowLocation;
  if (matchesSearchFilter(rowLocation)) return null;
  return rowLocation;
}

/** Title-based estimate, not an employer-provided HR grade. */
export function classifyHiringSeniority(title: string): string {
  const value = title.normalize("NFKC").toLocaleLowerCase();
  if (/\b(chief|ceo|cfo|cto|coo|cmo|cio|chro|president|vice president|vp|director|head of|managing director|general manager|country manager|global capability center)\b/.test(value)) {
    return "Director / Executive";
  }
  if (/\b(manager|supervisor)\b/.test(value)) return "Manager";
  if (/\b(senior|sr\.?|lead|principal|staff)\b/.test(value)) return "Senior / Lead";
  if (/\b(junior|jr\.?|intern|internship|trainee|graduate|entry[\s-]?level|apprentice)\b/.test(value)) {
    return "Early Career";
  }
  return "Mid-level / Specialist";
}

export function isHiringLeadershipRole(title: string): boolean {
  return /\b(chief|ceo|cfo|cto|coo|cmo|cio|chro|president|vice president|vp|director|head of|managing director|general manager|country manager|global capability center)\b/i.test(title);
}

export function toHiringJobDisplay(row: HiringJobRow): HiringJobDisplay {
  const firstSeenAt = row.first_seen_at ?? row.created_at ?? new Date(0).toISOString();
  return {
    id: String(row.id),
    title: typeof row.title === "string" && row.title.trim() ? row.title : "Untitled role",
    location: getActualHiringLocation(row),
    employmentType: row.employment_type ?? null,
    workArrangement: row.work_arrangement ?? null,
    postedAt: row.posted_at ?? null,
    postedText: row.posted_text ?? null,
    applicantCount: typeof row.applicant_count === "number" ? row.applicant_count : null,
    canonicalUrl: row.canonical_url ?? null,
    companyName: row.company_name ?? null,
    sourceType: typeof row.source_type === "string" ? row.source_type : "unknown",
    isActive: Boolean(row.is_active),
    firstSeenAt,
    lastSeenAt: row.last_seen_at ?? row.updated_at ?? firstSeenAt,
  };
}

/** Fetch all active jobs for one competitor in PostgREST-safe pages. */
export async function getHiringJobsForCompetitor(
  supabase: SB,
  organizationId: string,
  competitorId: string,
  options: { activeOnly?: boolean; limit?: number; pageSize?: number } = {}
): Promise<{ data: HiringJobDisplay[]; error: string | null }> {
  const pageSize = Math.min(1000, Math.max(1, options.pageSize ?? 1000));
  const rows: HiringJobRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const remaining = options.limit == null ? pageSize : Math.min(pageSize, options.limit - rows.length);
    if (remaining <= 0) break;
    let query = supabase
      .from("hiring_jobs")
      .select("id, organization_id, competitor_id, source_type, title, canonical_url, company_name, location, posted_text, posted_at, applicant_count, employment_type, work_arrangement, first_seen_at, last_seen_at, is_active, raw_data, created_at, updated_at")
      .eq("organization_id", organizationId)
      .eq("competitor_id", competitorId);
    if (options.activeOnly !== false) query = query.eq("is_active", true);
    query = query
      .order("first_seen_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + remaining - 1);
    const { data, error } = await query;
    if (error) return { data: [], error: error.message };
    const page = (data ?? []) as unknown as HiringJobRow[];
    rows.push(...page);
    if (page.length < remaining) break;
  }
  return { data: rows.map(toHiringJobDisplay), error: null };
}

/** Fetch all hiring rows in an organization, grouped by competitor_id. */
export async function getAllHiringJobs(
  supabase: SB,
  organizationId: string,
  options: { activeOnly?: boolean; limit?: number; pageSize?: number } = {}
): Promise<{ data: HiringJobRow[]; error: string | null }> {
  const pageSize = Math.min(1000, Math.max(1, options.pageSize ?? 1000));
  const rows: HiringJobRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const remaining = options.limit == null ? pageSize : Math.min(pageSize, options.limit - rows.length);
    if (remaining <= 0) break;
    let query = supabase
      .from("hiring_jobs")
      .select("*")
      .eq("organization_id", organizationId);
    if (options.activeOnly !== false) query = query.eq("is_active", true);
    query = query
      .order("first_seen_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + remaining - 1);
    const { data, error } = await query;
    if (error) return { data: [], error: error.message };
    const page = (data ?? []) as HiringJobRow[];
    rows.push(...page);
    if (page.length < remaining) break;
  }
  return { data: rows.map(row => ({ ...row, location: getActualHiringLocation(row) })), error: null };
}

/** Shared evidence-led workforce briefing for competitor and market pages. */
export function buildHiringAnalytics(jobs: readonly HiringAnalyticsJob[], now = Date.now()): HiringAnalytics {
  const activeJobs = jobs.filter(job => job.isActive !== false);
  const day = 24 * 60 * 60 * 1000;
  const current7Start = now - 7 * day;
  const previous7Start = now - 14 * day;
  const current30Start = now - 30 * day;
  const previous30Start = now - 60 * day;
  const firstSeen = (job: HiringAnalyticsJob) => {
    const timestamp = new Date(job.firstSeenAt).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  };
  const newLast7Days = activeJobs.filter(job => firstSeen(job) >= current7Start && firstSeen(job) <= now).length;
  const previous7Days = activeJobs.filter(job => firstSeen(job) >= previous7Start && firstSeen(job) < current7Start).length;
  const newLast30Days = activeJobs.filter(job => firstSeen(job) >= current30Start && firstSeen(job) <= now).length;
  const previous30Days = activeJobs.filter(job => firstSeen(job) >= previous30Start && firstSeen(job) < current30Start).length;

  const locationCounts = new Map<string, number>();
  const seniorityCounts = new Map<string, number>();
  for (const job of activeJobs) {
    const location = cleanText(job.location);
    if (location) locationCounts.set(location, (locationCounts.get(location) ?? 0) + 1);
    const level = classifyHiringSeniority(job.title ?? "");
    seniorityCounts.set(level, (seniorityCounts.get(level) ?? 0) + 1);
  }

  const topLocationCounts = [...locationCounts.entries()]
    .map(([location, count]) => ({ location, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const seniorityBreakdown = [...seniorityCounts.entries()]
    .map(([level, count]) => ({
      level,
      count,
      sharePercent: activeJobs.length ? Math.round((count / activeJobs.length) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);
  const leadershipRoles = activeJobs
    .filter(job => isHiringLeadershipRole(job.title))
    .sort((a, b) => firstSeen(b) - firstSeen(a))
    .slice(0, 6);

  return {
    totalActive: activeJobs.length,
    newLast7Days,
    previous7Days,
    weeklyChangePercent: previous7Days > 0
      ? Math.round(((newLast7Days - previous7Days) / previous7Days) * 1000) / 10
      : null,
    newLast30Days,
    previous30Days,
    monthlyChangePercent: previous30Days > 0
      ? Math.round(((newLast30Days - previous30Days) / previous30Days) * 1000) / 10
      : null,
    topLocations: topLocationCounts.map(item => item.location),
    topLocationCounts,
    seniorityBreakdown,
    dominantSeniority: seniorityBreakdown[0]?.level ?? null,
    leadershipRoleCount: activeJobs.filter(job => isHiringLeadershipRole(job.title)).length,
    leadershipRoles,
    comparisonNote: "Period movement is based on first_seen_at (when RivalMap first detected a listing), not the employer's original posting date. Historical backfills can skew week-on-week and month-on-month percentages.",
  };
}

export function buildHiringSummary(
  competitorId: string,
  jobs: HiringJobDisplay[],
  targets: HiringTargetRow[]
): HiringSummary {
  const analytics = buildHiringAnalytics(jobs);
  const roleCounts = new Map<string, number>();
  jobs.forEach(job => {
    const words = job.title.split(/[\s,/&-]+/).filter(word => word.length > 3);
    words.forEach(word => roleCounts.set(word, (roleCounts.get(word) ?? 0) + 1));
  });
  const topRoles = [...roleCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([role]) => role);
  const lastCrawledAt = targets
    .filter(target => target.competitor_id === competitorId && target.last_successful_crawl_at)
    .map(target => target.last_successful_crawl_at!)
    .sort()
    .pop() ?? null;
  return { ...analytics, competitorId, topRoles, lastCrawledAt, jobs };
}
