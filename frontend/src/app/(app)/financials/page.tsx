"use client";

import { useState, useMemo, useEffect } from "react";
import IntelHeader from "@/components/intel/IntelHeader";
import IntelFilters from "@/components/intel/IntelFilters";
import { FilterState } from "@/lib/types";
import type { CompetitorFinancials } from "@/data/mockFinancials";
import { loadFinancialUniverse } from "@/lib/financial-currency/financialData";
import { useOrgContext } from "@/lib/context/OrgContext";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { useFinancialCurrency } from "@/lib/financial-currency/FinancialCurrencyContext";
import {
  TrendingUp,
  TrendingDown,
  Users,
  Building2,
  ExternalLink,
  ChevronRight,
  BarChart3,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const MARGIN_METRICS = [
  { key: "adjustedOperatingMargin", label: "Adj. Op. Margin" },
  { key: "adjustedEbitdaMargin", label: "Adj. EBITDA Margin" },
  { key: "ebitdaMargin", label: "EBITDA Margin" },
  { key: "ebitMargin", label: "EBIT Margin" },
];

function getMargin(f: CompetitorFinancials): number | null {
  for (const m of MARGIN_METRICS) {
    const val = (f as any)[m.key];
    if (val !== null && val !== undefined) return val;
  }
  return null;
}

function getMarginLabel(f: CompetitorFinancials): string {
  for (const m of MARGIN_METRICS) {
    const val = (f as any)[m.key];
    if (val !== null && val !== undefined) return m.label;
  }
  return "Margin";
}

function GrowthBadge({ value }: { value: number | null }) {
  if (value === null) return <span className="text-gray-400 text-[12px] font-bold">—</span>;
  const positive = value >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[12px] font-extrabold",
        positive ? "text-emerald-600" : "text-red-500"
      )}
    >
      {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {positive ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
}

function MarginBar({ value }: { value: number | null }) {
  if (value === null) return <div className="text-gray-400 text-[11px]">—</div>;
  const pct = Math.min(value, 30); // cap at 30% for bar width
  return (
    <div className="mt-1">
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#A05AFF] to-[#4BCBEB]"
          style={{ width: `${(pct / 30) * 100}%` }}
        />
      </div>
    </div>
  );
}

export default function FinancialsPage() {
  const { formatMetric } = useFinancialCurrency();
  const { organizationId } = useOrgContext();
  const [financials, setFinancials] = useState<CompetitorFinancials[]>([]);
  const [loadingFinancials, setLoadingFinancials] = useState(true);
  const [financialsError, setFinancialsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!SUPABASE_CONFIGURED || !organizationId) {
        setFinancialsError("Supabase workspace context is unavailable. Financial records could not be loaded.");
        setLoadingFinancials(false);
        return;
      }
      try {
        const rows = await loadFinancialUniverse(createClient(), organizationId);
        if (cancelled) return;
        setFinancials(rows);
        setFinancialsError(null);
      } catch (error) {
        if (cancelled) return;
        setFinancialsError(error instanceof Error ? error.message : "Could not load financial records from Supabase.");
      } finally {
        if (!cancelled) setLoadingFinancials(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [organizationId]);

  const [filters, setFilters] = useState<FilterState>({
    competitor: [],
    signal: [],
    geography: [],
    businessLine: [],
    function: [],
    time: "FY2025",
  });

  const [openingSlug, setOpeningSlug] = useState<string | null>(null);
  const openingCompetitor = financials.find((company) => company.slug === openingSlug);

  const filtered = useMemo(() => {
    return financials.filter((f) => {
      if (filters.competitor.length > 0 && !filters.competitor.includes(f.name)) return false;
      return true;
    });
  }, [filters, financials]);

  const totalRevCount = filtered.filter((f) => f.revenue !== null).length;
  const marginValues = filtered.map((f) => getMargin(f)).filter((v): v is number => v !== null);
  const growthValues = filtered.map((f) => f.revenueGrowth ?? f.organicGrowth).filter((v): v is number => v !== null);
  const avgMargin = marginValues.length ? marginValues.reduce((a, b) => a + b, 0) / marginValues.length : Number.NaN;
  const avgGrowth = growthValues.length ? growthValues.reduce((a, b) => a + b, 0) / growthValues.length : Number.NaN;

  return (
    <div className="flex flex-col min-h-full bg-[#F8F9FC]">
      <IntelHeader
        timeFilter={filters.time}
        setTimeFilter={(t) => setFilters((f) => ({ ...f, time: t }))}
        title="Financial Intelligence"
        subtitle="Verified financial disclosures and market data across the TIC competitive landscape."
      />
      <IntelFilters filters={filters} setFilters={setFilters} />

      {loadingFinancials && <div className="px-6 py-4 text-[12px] font-semibold text-slate-500">Loading financial disclosures from Supabase…</div>}
      {financialsError && <div className="mx-6 my-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] font-semibold text-amber-900">{financialsError}</div>}

      {openingSlug && (
        <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/25 p-4 backdrop-blur-[2px]" role="status" aria-live="polite">
          <div className="flex w-full max-w-sm items-center gap-4 rounded-2xl border border-white/70 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.22)]">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-extrabold text-slate-900">Opening {openingCompetitor?.name ?? "competitor"} profile</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">Loading financial statements, peer comparisons and source details…</p>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 px-6 py-8 lg:px-10">
        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            {
              label: "Companies Tracked",
              value: `${filtered.length}`,
              sub: "TIC competitive set",
              icon: Building2,
              color: "text-[#A05AFF]",
              bg: "bg-[#A05AFF]/8",
            },
            {
              label: "Revenue Disclosed",
              value: `${totalRevCount} / ${filtered.length}`,
              sub: "Verified official sources",
              icon: BarChart3,
              color: "text-[#4BCBEB]",
              bg: "bg-[#4BCBEB]/8",
            },
            {
              label: "Avg. Operating Margin",
              value: isNaN(avgMargin) ? "—" : `${avgMargin.toFixed(1)}%`,
              sub: "Where margin disclosed",
              icon: TrendingUp,
              color: "text-emerald-600",
              bg: "bg-emerald-50",
            },
            {
              label: "Avg. Revenue Growth",
              value: isNaN(avgGrowth) ? "—" : `${avgGrowth.toFixed(1)}%`,
              sub: "Reported or organic",
              icon: TrendingUp,
              color: "text-blue-600",
              bg: "bg-blue-50",
            },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
              <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center mb-3", kpi.bg)}>
                <kpi.icon className={cn("w-4.5 h-4.5", kpi.color)} strokeWidth={2.5} />
              </div>
              <p className="text-[22px] font-extrabold text-gray-900 tracking-tight leading-none">
                {kpi.value}
              </p>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mt-1">
                {kpi.label}
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">{kpi.sub}</p>
            </div>
          ))}
        </div>

        {/* Section Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-[17px] font-extrabold text-gray-900 tracking-tight">
              Competitive Universe
            </h2>
            <p className="text-[12px] text-gray-500 font-medium mt-0.5">
              Click any company to explore its connected financial disclosures, charts, ratios, and sources
            </p>
          </div>
          <div className="text-[12px] font-bold text-gray-400 uppercase tracking-widest bg-gray-100 px-3 py-1.5 rounded-full">
            {filtered.length} Companies · Latest disclosed period
          </div>
        </div>

        {/* Competitor Cards Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 xl:gap-6">
          {filtered.map((comp) => {
            const margin = getMargin(comp);
            const marginLabel = getMarginLabel(comp);
            const hasFullData = comp.revenue !== null;

            return (
              <a
                key={comp.slug}
                href={`/financials/${comp.slug}`}
                onClick={() => {
                  // Show feedback, then let the browser perform a native
                  // same-origin navigation. This avoids a stuck client route
                  // transition while preserving open-in-new-tab behaviour.
                  setOpeningSlug(comp.slug);
                }}
                aria-busy={openingSlug === comp.slug}
                className={cn(
                  "group relative flex min-h-[306px] flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_2px_10px_rgba(15,23,42,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(15,23,42,0.11)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2",
                  openingSlug === comp.slug ? "border-violet-300" : "border-slate-200/90 hover:border-violet-200"
                )}
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#A05AFF] via-[#4BCBEB] to-transparent opacity-80" aria-hidden="true" />
                {/* Card Header */}
                <div className="p-5 pb-4 sm:p-5 sm:pb-4">
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-100 bg-gradient-to-br from-violet-50 to-cyan-50 text-violet-600 transition-colors group-hover:border-violet-200">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-[15px] font-extrabold leading-tight tracking-tight text-slate-900 transition-colors group-hover:text-violet-700">
                          {comp.name}
                        </h3>
                        <p className="mt-1 text-[10px] font-medium leading-relaxed text-slate-400">
                          {comp.period} · {comp.source.type}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {comp.source.verified ? (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-full">
                          <AlertCircle className="w-3 h-3" />
                          Estimated
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Primary Revenue Metric */}
                  <div className="mb-5 rounded-xl border border-slate-100 bg-gradient-to-r from-violet-50/80 to-cyan-50/70 px-4 py-3.5">
                    <p className="mb-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-slate-500">
                      Revenue · {comp.period}
                    </p>
                    {hasFullData ? (
                      <p className="text-[24px] font-black tracking-tight text-slate-950">
                        {formatMetric(comp.revenue)}
                      </p>
                    ) : (
                      <p className="text-[16px] font-bold text-gray-400 italic">Not publicly disclosed</p>
                    )}
                  </div>

                  {/* KPI Grid */}
                  <div className="grid grid-cols-3 divide-x divide-slate-100">
                    <div>
                      <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                        Growth
                      </p>
                      <GrowthBadge value={comp.revenueGrowth ?? comp.revenueGrowthConstantCurrency} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                        Organic
                      </p>
                      <GrowthBadge value={comp.organicGrowth} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                        Employees
                      </p>
                      <span className="flex items-center gap-1.5 text-[12px] font-extrabold tabular-nums text-slate-800">
                        <Users className="w-3 h-3 text-gray-400" />
                        {comp.employees ? comp.employees.toLocaleString() : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Margin Bar Section */}
                {margin !== null && (
                  <div className="px-5 pb-5">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                        {marginLabel}
                      </p>
                      <p className="text-[13px] font-black tabular-nums text-slate-900">{margin.toFixed(1)}%</p>
                    </div>
                    <MarginBar value={margin} />
                  </div>
                )}

                {/* Card Footer CTA */}
                <div className="mt-auto flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 transition-colors group-hover:bg-violet-50/70">
                  <span className="inline-flex items-center gap-2 text-[11px] font-extrabold text-slate-600 transition-colors group-hover:text-violet-700">
                    {openingSlug === comp.slug ? (
                      <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Opening {comp.name}…</>
                    ) : (
                      <>View full financial intelligence</>
                    )}
                  </span>
                  {openingSlug === comp.slug ? (
                    <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400 transition-all group-hover:translate-x-0.5 group-hover:text-violet-700" />
                  )}
                </div>
              </a>
            );
          })}
          {!loadingFinancials && !financialsError && filtered.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="text-[15px] font-extrabold text-slate-800">No financial coverage found</p>
              <p className="mt-1 text-[12px] text-slate-500">No normalized financial facts are connected to this workspace yet.</p>
            </div>
          )}
        </div>

        {/* Source Attribution */}
        <div className="mt-10 border-t border-gray-200 pt-6">
          <p className="text-[11px] text-gray-400 font-medium">
            Company metrics are loaded from the TIC workspace financial_facts and financial_sources tables. Original reported currencies are retained; display conversion uses the global currency selector.
          </p>
        </div>
      </div>
    </div>
  );
}
