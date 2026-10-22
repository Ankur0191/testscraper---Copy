/**
 * useHiring — cached and realtime hiring intelligence for a competitor.
 * Uses organization-scoped RLS and stale-while-revalidate so navigation stays
 * fast without presenting an empty state while a refresh is in flight.
 */
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { getHiringJobsForCompetitor, buildHiringSummary } from "@/lib/supabase/queries/hiring";
import { useOrgContext } from "@/lib/context/OrgContext";
import { fetchClientCached, readClientCache } from "@/lib/cache/clientDataCache";
import type { HiringJobDisplay, HiringSummary } from "@/lib/supabase/queries/hiring";

type UseHiringResult = {
  jobs: HiringJobDisplay[];
  summary: HiringSummary | null;
  loading: boolean;
  refreshing: boolean;
  realtimeConnected: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

export function useHiring(
  competitorId: string | null,
  organizationIdOverride?: string | null,
): UseHiringResult {
  const { organizationId: contextOrganizationId } = useOrgContext();
  const organizationId = organizationIdOverride !== undefined ? organizationIdOverride : contextOrganizationId;
  const cacheKey = organizationId && competitorId ? `hiring:${organizationId}:${competitorId}` : "";
  const cachedAtMount = cacheKey ? readClientCache<HiringJobDisplay[]>(cacheKey) : null;

  const [jobs, setJobs] = useState<HiringJobDisplay[]>(() => cachedAtMount?.value ?? []);
  const [loading, setLoading] = useState(() => !cachedAtMount);
  const [refreshing, setRefreshing] = useState(() => Boolean(cachedAtMount));
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const realtimeConnectedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  if (!supabaseRef.current && SUPABASE_CONFIGURED) supabaseRef.current = createClient();

  const load = useCallback(async () => {
    const cached = cacheKey ? readClientCache<HiringJobDisplay[]>(cacheKey) : null;
    if (!supabaseRef.current) {
      setError("Supabase is not configured for this deployment.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (!organizationId || !competitorId) {
      setJobs(cached?.value ?? []);
      setError(!organizationId ? "Workspace context is unavailable. Reload the competitor page to resolve its workspace." : "Competitor ID is missing.");
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setLoading(!cached);
    setRefreshing(Boolean(cached));

    try {
      const nextJobs = await fetchClientCached(cacheKey, async () => {
        const result = await getHiringJobsForCompetitor(
          supabaseRef.current!,
          organizationId,
          competitorId,
          { limit: 300 },
        );
        if (result.error) throw new Error(result.error);
        return result.data;
      });
      setJobs(nextJobs);
      setError(null);
    } catch (caught) {
      // Keep the last successful cache visible during transient failures.
      setJobs(cached?.value ?? []);
      setError(caught instanceof Error ? caught.message : "Unable to load hiring records.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheKey, organizationId, competitorId]);

  useEffect(() => {
    const cached = cacheKey ? readClientCache<HiringJobDisplay[]>(cacheKey) : null;
    if (cached) {
      setJobs(cached.value);
      setLoading(false);
      setRefreshing(true);
    } else {
      setJobs([]);
      setLoading(true);
    }
    void load();
  }, [cacheKey, load]);

  // Live updates. A small debounce coalesces a batch of row changes into one refresh.
  useEffect(() => {
    if (!organizationId || !competitorId || !supabaseRef.current) return;
    const supabase = supabaseRef.current;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { void load(); }, 300);
    };

    const channel = supabase
      .channel(`hiring:${organizationId}:${competitorId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "hiring_jobs",
        filter: `organization_id=eq.${organizationId}`,
      }, scheduleRefresh)
      .subscribe((status) => {
        const connected = status === "SUBSCRIBED";
        realtimeConnectedRef.current = connected;
        setRealtimeConnected(connected);
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("[useHiring] Realtime subscription status:", status);
        }
      });

    // Revalidate when the user returns to the tab, plus a gentle 2-minute
    // fallback if a websocket is interrupted by a proxy or sleeping laptop.
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const fallbackTimer = setInterval(() => {
      if (document.visibilityState === "visible" && !realtimeConnectedRef.current) void load();
    }, 120_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      clearInterval(fallbackTimer);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      void supabase.removeChannel(channel);
    };
  }, [organizationId, competitorId, load]);

  const summary: HiringSummary | null = jobs.length > 0
    ? buildHiringSummary(competitorId ?? "", jobs, [])
    : null;

  return { jobs, summary, loading, refreshing, realtimeConnected, error, reload: load };
}
