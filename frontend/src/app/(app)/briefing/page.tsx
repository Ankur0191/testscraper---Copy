"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, LoaderCircle, Search, X } from "lucide-react";
import { useOrgContext } from "@/lib/context/OrgContext";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";

type CompetitorOption = {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
};

const REPORT_PERIODS = [
  { label: "Past 10 days", value: "10" },
  { label: "Past 30 days", value: "30" },
  { label: "Past 90 days", value: "90" },
  { label: "Past 180 days", value: "180" },
  { label: "Past 365 days", value: "365" },
  { label: "Custom range", value: "custom" },
];

export default function BriefingPage() {
  const { organizationId } = useOrgContext();
  const [competitors, setCompetitors] = useState<CompetitorOption[]>([]);
  const [selected, setSelected] = useState<CompetitorOption[]>([]);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("10");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCompetitors() {
      if (!organizationId || !SUPABASE_CONFIGURED) {
        setCompetitors([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("competitors")
          .select("id,name,slug,domain,is_primary,is_tracked")
          .eq("organization_id", organizationId)
          .eq("is_tracked", true)
          .eq("is_primary", false)
          .order("name", { ascending: true });

        if (error) throw error;
        if (!cancelled) {
          setCompetitors((data ?? []).map((row) => ({
            id: row.id,
            name: row.name,
            slug: row.slug,
            domain: row.domain ?? null,
          })));
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "Competitors could not be loaded.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCompetitors();
    return () => { cancelled = true; };
  }, [organizationId]);

  const matchingCompetitors = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return competitors
      .filter((company) =>
        !selected.some((chosen) => chosen.id === company.id) &&
        [company.name, company.domain ?? "", company.slug].some((value) => value.toLowerCase().includes(query))
      )
      .slice(0, 8);
  }, [competitors, search, selected]);

  const addCompetitor = (company: CompetitorOption) => {
    setSelected((current) => current.some((item) => item.id === company.id) ? current : [...current, company]);
    setSearch("");
  };

  const removeCompetitor = (id: string) => {
    setSelected((current) => current.filter((company) => company.id !== id));
  };

  return (
    <main className="min-h-full bg-[var(--background)] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
            RivalMap Intelligence
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Briefing
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">
            Prepare competitor briefings from recent developments across your tracked companies.
          </p>
        </header>

        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_240px]">
            <div className="min-w-0">
              <label htmlFor="briefing-company-search" className="mb-2 block text-xs font-semibold text-[var(--text-primary)]">
                Select competitors
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="briefing-company-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search company name or domain..."
                  autoComplete="off"
                  className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-10 pr-4 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
                />
                {search.trim() && (
                  <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl">
                    {loading ? (
                      <div className="flex items-center gap-2 px-3 py-3 text-xs text-[var(--text-secondary)]">
                        <LoaderCircle className="h-4 w-4 animate-spin" /> Loading competitors...
                      </div>
                    ) : matchingCompetitors.length ? (
                      matchingCompetitors.map((company) => (
                        <button
                          key={company.id}
                          type="button"
                          onClick={() => addCompetitor(company)}
                          className="flex w-full items-center justify-between gap-3 border-b border-[var(--border)] px-3 py-3 text-left last:border-0 hover:bg-[var(--background)]"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{company.name}</span>
                            {company.domain && <span className="mt-0.5 block truncate text-[11px] text-[var(--text-secondary)]">{company.domain}</span>}
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-[var(--accent)]">Add</span>
                        </button>
                      ))
                    ) : (
                      <p className="px-3 py-3 text-xs text-[var(--text-secondary)]">
                        {loadError ? "Company search is unavailable." : "No matching tracked competitors."}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 flex min-h-9 flex-wrap gap-2">
                {selected.map((company) => (
                  <span key={company.id} className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--accent)]/25 bg-[var(--accent)]/10 py-1 pl-3 pr-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <span className="max-w-[220px] truncate">{company.name}</span>
                    <button
                      type="button"
                      onClick={() => removeCompetitor(company.id)}
                      aria-label={`Remove ${company.name}`}
                      className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {!selected.length && (
                  <span className="py-1 text-xs text-[var(--text-secondary)]">No companies selected yet.</span>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="briefing-period" className="mb-2 block text-xs font-semibold text-[var(--text-primary)]">
                Reporting period
              </label>
              <div className="relative">
                <select
                  id="briefing-period"
                  value={period}
                  onChange={(event) => setPeriod(event.target.value)}
                  className="h-11 w-full appearance-none rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 pr-9 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
                >
                  {REPORT_PERIODS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              </div>

              {period === "custom" && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-[10px] font-semibold text-[var(--text-secondary)]">
                    From
                    <input
                      type="date"
                      value={startDate}
                      max={endDate || undefined}
                      onChange={(event) => setStartDate(event.target.value)}
                      className="mt-1 h-9 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="text-[10px] font-semibold text-[var(--text-secondary)]">
                    To
                    <input
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(event) => setEndDate(event.target.value)}
                      className="mt-1 h-9 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="mt-5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-5 py-12 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--background)] text-[var(--text-secondary)]">
            <Check className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">Briefing workspace</h2>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-5 text-[var(--text-secondary)]">
            {selected.length
              ? `${selected.length} competitor${selected.length === 1 ? "" : "s"} selected · ${period === "custom" ? "Custom date range" : `Past ${period} days`}. The briefing layout will be added after you share the design reference.`
              : "Search for and select one or more competitors, then choose how far back the briefing should look. The report layout will follow your design reference."}
          </p>
          {loadError && <p className="mt-3 text-xs text-red-600">Could not load competitor list: {loadError}</p>}
          {!loading && !loadError && competitors.length === 0 && (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">No tracked competitors were found in this workspace.</p>
          )}
        </section>
      </div>
    </main>
  );
}
