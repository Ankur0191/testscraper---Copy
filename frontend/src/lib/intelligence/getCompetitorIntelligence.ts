// ── Intelligence Service ─────────────────────────────────────────────────────
// Returns a CompetitorIntelligence record for a given competitor.
//
// Real governance data: SGS, Intertek, Applus+ use real scraped data.
//   → isMock: false, no mock banner shown, source buttons show real URLs.
//
// All other competitors: mock/seed data, isMock: true.
//
// Stage 3: check SUPABASE_CONFIGURED and call the real API first;
//          fall back to mock only if the call fails.
//
// The frontend never reads raw crawler JSON. Crawler output → Supabase tables →
// this service → normalized CompetitorIntelligence → components.

import { competitorRepository } from "@/lib/competitors/repository";
import { getMockGovernance } from "@/data/mockGovernance";
import { REAL_GOVERNANCE, hasRealGovernance } from "@/data/realGovernance";
import { MOCK_INTELLIGENCE } from "@/data/mockIntelligence";
import { SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { createServiceRoleClient } from "@/lib/supabase/server";
import type { CompetitorIntelligence, IntelligenceStatus } from "@/lib/intelligence/types";
import type { IntelligenceSignal } from "@/lib/types";

/**
 * Filter mock intelligence signals to a specific competitor by slug.
 */
export function getMockSignalsForCompetitor(slug: string): IntelligenceSignal[] {
  return MOCK_INTELLIGENCE.filter(s => s.company.slug === slug);
}

/**
 * Return full intelligence for a competitor.
 *
 * Governance resolution order:
 *   1. Real scraped data (SGS / Intertek / Applus+) → isMock: false
 *   2. Mock governance (all others)                 → isMock: true
 *
 * Stage 3: uncomment the Supabase fetch block to replace mock signals too.
 */
export async function getCompetitorIntelligence(
  competitorIdOrSlug: string
): Promise<CompetitorIntelligence> {
  const competitor =
    competitorRepository.getById(competitorIdOrSlug) ??
    competitorRepository.getBySlug(competitorIdOrSlug);

  if (!competitor) {
    throw new Error(`Competitor not found: ${competitorIdOrSlug}`);
  }

  // ── Governance: real data for SGS / Intertek / Applus+ ───────────────────
  const isRealGovernance = hasRealGovernance(competitor.slug);
  const governance = isRealGovernance
    ? REAL_GOVERNANCE[competitor.slug]
    : getMockGovernance(competitor.slug);

  // ── Signals: Fetch live developments from Supabase ────────────────────────
  let signals = getMockSignalsForCompetitor(competitor.slug);
  let isMock = !isRealGovernance; // base mock state on governance unless signals overwrite it

  try {
    const supabase = await createServiceRoleClient();
    const { data: devs, error } = await supabase
      .from("developments")
      .select("*")
      .eq("company_id", competitor.slug);

    if (!error && devs && devs.length > 0) {
      signals = devs.map((d: any) => ({
        id: d.id,
        company: {
          name: d.company_name,
          slug: d.company_id,
        },
        pillar: d.category,
        type: d.event_type,
        category: d.category,
        title: d.title,
        summary: d.summary,
        whyItMatters: d.why_it_matters || undefined,
        date: new Date(d.published_at || d.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
        geography: d.geography || undefined,
        businessLine: d.business_line || undefined,
        source: {
          name: d.source_title,
          url: d.source_url,
          publishedAt: d.published_at,
        }
      }));
      
      // If we got real signals, we can say it's partially or fully real depending on governance.
      // The `isMock` boolean here determines if we show the global mock banner.
      // If we have real signals, we should not show the banner on this competitor page (or at least acknowledge real data).
      isMock = false; 
    }
  } catch (err) {
    console.error("Failed to fetch competitor developments from Supabase, falling back to mock", err);
  }

  // ── Section status ────────────────────────────────────────────────────────
  const govUrls = competitor.scrapingUrls?.governance;
  const governanceStatus: IntelligenceStatus = governance
    ? "available"
    : govUrls && Object.values(govUrls).some(arr => arr.length > 0)
      ? "pending"
      : "not_configured";

  const newsUrls = competitor.scrapingUrls?.news;
  const newsStatus: IntelligenceStatus = newsUrls &&
    Object.values(newsUrls).some(arr => arr.length > 0)
    ? "pending"
    : "not_configured";

  const linkedinUrls = competitor.scrapingUrls?.linkedin;
  const linkedinStatus: IntelligenceStatus = linkedinUrls &&
    Object.values(linkedinUrls).some(v => !!v)
    ? "pending"
    : "not_configured";

  return {
    competitorId: competitor.id,
    signals,
    governance,
    news: undefined,
    linkedin: undefined,
    updatedAt: competitor.updatedAt,
    status: "available",
    isMock,
    sectionStatus: {
      governance: governanceStatus,
      news: newsStatus,
      linkedin: linkedinStatus,
    },
  };
}
