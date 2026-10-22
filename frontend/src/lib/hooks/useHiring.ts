/**
 * useHiring — React hook for live hiring intelligence.
 * Loads hiring_jobs from Supabase for a specific competitor.
 */

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { getHiringJobsForCompetitor, buildHiringSummary } from "@/lib/supabase/queries/hiring";
import { useOrgContext } from "@/lib/context/OrgContext";
import type { HiringJobDisplay, HiringSummary } from "@/lib/supabase/queries/hiring";

type UseHiringResult = {
  jobs: HiringJobDisplay[];
  summary: HiringSummary | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

export function useHiring(competitorId: string | null): UseHiringResult {
  const { organizationId } = useOrgContext();
  const [jobs, setJobs] = useState<HiringJobDisplay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabaseRef = useRef(SUPABASE_CONFIGURED ? createClient() : null);

  const load = useCallback(async () => {
    if (!supabaseRef.current) {
      setJobs([]);
      setLoading(false);
      return;
    }
    if (!organizationId || !competitorId) {
      setJobs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const { data, error: err } = await getHiringJobsForCompetitor(
        supabaseRef.current,
        organizationId,
        competitorId,
        { limit: 300 }
      );
      setJobs(data);
      setError(err);
    } catch (caught) {
      // A transient browser/network exception must not take down the entire
      // competitor page; keep the failure local to the hiring panel.
      setJobs([]);
      setError(caught instanceof Error ? caught.message : "Unable to load hiring records.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, competitorId]);

  useEffect(() => { load(); }, [load]);

  // Realtime: refresh on new hiring_jobs for this competitor
  useEffect(() => {
    if (!organizationId || !competitorId || !supabaseRef.current) return;
    const supabase = supabaseRef.current;

    const channel = supabase
      .channel(`hiring:${organizationId}:${competitorId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "hiring_jobs",
        filter: `organization_id=eq.${organizationId}`,
      }, () => {
        // Re-fetch on any change
        load();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [organizationId, competitorId, load]);

  const summary = jobs.length > 0
    ? buildHiringSummary(competitorId ?? "", jobs, [])
    : null;

  return { jobs, summary, loading, error, reload: load };
}
