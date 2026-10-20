/**
 * useTechnology — React hook for live technology intelligence.
 * Builds a full tech stack for a competitor from Supabase.
 */

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { getTechStackForCompetitor } from "@/lib/supabase/queries/technology";
import { useOrgContext } from "@/lib/context/OrgContext";
import type { TechSummary } from "@/lib/supabase/queries/technology";

type UseTechResult = {
  techSummary: TechSummary | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

export function useTechnology(competitorId: string | null): UseTechResult {
  const { organizationId } = useOrgContext();
  const [techSummary, setTechSummary] = useState<TechSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabaseRef = useRef(SUPABASE_CONFIGURED ? createClient() : null);

  const load = useCallback(async () => {
    if (!organizationId || !competitorId || !supabaseRef.current) {
      setTechSummary(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    const { data, error: err } = await getTechStackForCompetitor(
      supabaseRef.current,
      organizationId,
      competitorId
    );
    setTechSummary(data);
    setError(err);
    setLoading(false);
  }, [organizationId, competitorId]);

  useEffect(() => { load(); }, [load]);

  return { techSummary, loading, error, reload: load };
}
