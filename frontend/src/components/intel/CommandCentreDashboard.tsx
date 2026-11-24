"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Cpu,
  FileSearch,
  Globe2,
  Handshake,
  Landmark,
  Lightbulb,
  Network,
  Newspaper,
  RadioTower,
  Scale,
  ShieldAlert,
  Target,
  Users,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { FilterState, IntelligenceSignal } from "@/lib/types";
import { TIME_FILTERS } from "@/lib/constants";
import { normalizeSignalType, parseSignalDate } from "@/lib/intelligence/normalization";
import IntelFilters from "@/components/intel/IntelFilters";

type DashboardCompetitor = {
  id: string;
  slug: string;
  name: string;
  domain?: string | null;
  logoUrl?: string | null;
  revenue?: string | null;
  growth?: string | null;
  isPrimary: boolean;
  isTracked: boolean;
};

type CommandCentreProps = {
  intelligence: IntelligenceSignal[];
  feedIntelligence: IntelligenceSignal[];
  competitors: DashboardCompetitor[];
  trackedCompetitorCount: number;
  totalSignalCount: number;
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  onTimeFilterChange: (value: string) => void;
  customStartDate: string;
  customEndDate: string;
  onCustomStartDateChange: (value: string) => void;
  onCustomEndDateChange: (value: string) => void;
  globalSearchQuery: string;
  onClearSearch: () => void;
  loading: boolean;
  lastRefreshedAt: string | null;
  refreshError: string | null;
  onSelectSignal: (type: string) => void;
  onSelectCompetitor: (name: string, signalType?: string) => void;
  onOpenExplorer: () => void;
};

const PILLARS: Array<{
  name: string;
  description: string;
  icon: LucideIcon;
  href?: string;
  explore?: boolean;
}> = [
  { name: "Business Description", description: "Company profiles and business footprint", icon: Building2, href: "/competitors" },
  { name: "Financial Intelligence", description: "Financial performance and disclosures", icon: CircleDollarSign, href: "/financials" },
  { name: "M&A Intelligence", description: "Acquisitions, divestments and ownership", icon: Handshake, href: "/competitors" },
  { name: "Business Insights", description: "Executive signals and synthesized context", icon: Lightbulb, explore: true },
  { name: "Governance Intelligence", description: "Leadership, boards and governance", icon: Landmark, href: "/governance" },
  { name: "Commercial Intelligence", description: "Services, contracts and market activity", icon: BriefcaseBusiness, href: "/competitors" },
  { name: "Digital & Social Intelligence", description: "Digital presence and social activity", icon: Network, href: "/technology" },
  { name: "Business & Clients Intelligence", description: "Customers, relationships and contracts", icon: Users, href: "/competitors" },
  { name: "Threat & Predictive AI", description: "Emerging risks and forward-looking signals", icon: ShieldAlert, href: "/news" },
  { name: "Corporate Intelligence", description: "Corporate structure and leadership context", icon: FileSearch, href: "/governance" },
  { name: "Technology Intelligence", description: "Technology, products and innovation", icon: Cpu, href: "/technology" },
  { name: "Market & Competitive", description: "Competitor landscape and market shifts", icon: BarChart3, href: "/competitors" },
];

function signalTimestamp(signal: IntelligenceSignal) {
  return parseSignalDate(signal.source?.publishedAt) ?? parseSignalDate(signal.date);
}

function formatSignalDate(signal: IntelligenceSignal) {
  const date = signalTimestamp(signal);
  return date
    ? date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "Date unavailable";
}

function formatRefreshTime(value: string | null) {
  if (!value) return "Waiting for first refresh";
  return new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function PanelTitle({ eyebrow, title, detail, action }: {
  eyebrow?: string;
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[var(--accent)]">{eyebrow}</p>}
        <h2 className="mt-0.5 text-[15px] font-extrabold tracking-tight text-[var(--text-primary)]">{title}</h2>
        {detail && <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{detail}</p>}
      </div>
      {action}
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon, onClick }: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        {onClick && <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)]" />}
      </div>
      <p className="mt-3 font-display text-[27px] font-black leading-none tracking-tight tabular-nums text-[var(--text-primary)]">{value}</p>
      <p className="mt-1.5 text-[11px] font-extrabold text-[var(--text-primary)]">{label}</p>
      <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">{detail}</p>
    </>
  );

  const className = "min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-[var(--card-shadow)] transition hover:-translate-y-0.5 hover:border-[var(--accent)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
  return onClick ? (
    <button type="button" onClick={onClick} className={className}>{content}</button>
  ) : (
    <div className={className}>{content}</div>
  );
}

export default function CommandCentreDashboard({
  intelligence,
  feedIntelligence,
  competitors,
  trackedCompetitorCount,
  totalSignalCount,
  filters,
  onFiltersChange,
  onTimeFilterChange,
  customStartDate,
  customEndDate,
  onCustomStartDateChange,
  onCustomEndDateChange,
  globalSearchQuery,
  onClearSearch,
  loading,
  lastRefreshedAt,
  refreshError,
  onSelectSignal,
  onSelectCompetitor,
  onOpenExplorer,
}: CommandCentreProps) {
  const themeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    intelligence.forEach((signal) => {
      const theme = normalizeSignalType(signal.type, signal.category, signal.pillar) || "Other";
      counts.set(theme, (counts.get(theme) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [intelligence]);

  const geographyCounts = useMemo(() => {
    const counts = new Map<string, number>();
    intelligence.forEach((signal) => {
      const geography = signal.geography?.trim();
      if (geography) counts.set(geography, (counts.get(geography) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [intelligence]);

  const competitorRows = useMemo(() => {
    const counts = new Map<string, number>();
    intelligence.forEach((signal) => counts.set(signal.company.slug, (counts.get(signal.company.slug) ?? 0) + 1));
    return competitors
      .map((competitor) => ({ ...competitor, signalCount: counts.get(competitor.slug) ?? 0 }))
      .filter((competitor) => competitor.isTracked)
      .sort((a, b) => b.signalCount - a.signalCount || a.name.localeCompare(b.name))
      .slice(0, 5);
  }, [competitors, intelligence]);

  const recentSignals = useMemo(() => {
    const source = feedIntelligence.length > 0 ? feedIntelligence : intelligence;
    return [...source]
      .sort((a, b) => (signalTimestamp(b)?.getTime() ?? 0) - (signalTimestamp(a)?.getTime() ?? 0))
      .slice(0, 5);
  }, [feedIntelligence, intelligence]);

  const geographyCount = useMemo(
    () => new Set(intelligence.map((signal) => signal.geography?.trim()).filter(Boolean)).size,
    [intelligence]
  );
  const sourceCount = useMemo(
    () => new Set(intelligence.map((signal) => signal.source?.name?.trim()).filter(Boolean)).size,
    [intelligence]
  );

  const activeFilterCount = [
    filters.competitor,
    filters.signal,
    filters.geography,
    filters.businessLine,
    filters.function,
  ].reduce((total, values) => total + (Array.isArray(values) ? values.length : 0), 0);

  const metricCards = [
    { label: "Signals in view", value: intelligence.length.toLocaleString(), detail: loading ? "Refreshing intelligence" : "Within the selected time window", icon: Activity, onClick: onOpenExplorer },
    { label: "Tracked competitors", value: trackedCompetitorCount.toLocaleString(), detail: "Competitors monitored in this workspace", icon: Building2 },
    { label: "Signal categories", value: themeCounts.length.toLocaleString(), detail: "Distinct categories represented in this view", icon: Layers3Icon },
    { label: "Markets represented", value: geographyCount.toLocaleString(), detail: "Geographies present in matching signals", icon: Globe2 },
  ];

  const barMax = Math.max(1, ...themeCounts.map(([, count]) => count));
  const geoMax = Math.max(1, ...geographyCounts.map(([, count]) => count));
  const primaryCompany = competitors.find((competitor) => competitor.isPrimary);
  const lastUpdatedLabel = formatRefreshTime(lastRefreshedAt);

  return (
    <div className="min-h-full bg-[var(--background)] px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      <div className="mx-auto max-w-[1720px] space-y-4">
        <section className="relative overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_82%_12%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_38%),linear-gradient(110deg,color-mix(in_srgb,var(--surface)_90%,var(--accent-soft))_0%,var(--surface)_58%)]" />
          <div className="relative flex flex-col gap-5 px-5 py-6 sm:px-7 lg:flex-row lg:items-end lg:justify-between lg:px-9 lg:py-7">
            <div className="min-w-0 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[var(--accent-strong)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--positive)]" />
                  Executive intelligence
                </span>
                <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                  {loading ? "Refreshing" : refreshError ? "Refresh delayed" : "Live workspace"}
                </span>
              </div>
              <h1 className="mt-3 font-display text-[clamp(28px,3.3vw,46px)] font-black leading-[1.02] tracking-[-0.055em] text-[var(--text-primary)]">
                The Advantage of <span className="text-[var(--accent)]">Knowing More.</span>
              </h1>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--text-secondary)]">
                Your executive view of competitors, market developments and the 12 RivalMap intelligence pillars.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                  <CalendarClock className="h-3.5 w-3.5" />
                  {filters.time || "Last 90 Days"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                  <RadioTower className="h-3.5 w-3.5" />
                  {sourceCount} named sources in view
                </span>
                {primaryCompany && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                    <Building2 className="h-3.5 w-3.5" />
                    Primary company: {primaryCompany.name}
                  </span>
                )}
              </div>
            </div>

            <div className="flex w-full shrink-0 flex-col gap-2 lg:w-auto lg:items-end">
              <div className="inline-flex w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1 sm:w-auto">
                <span className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-[10px] font-extrabold text-[var(--accent)] shadow-sm sm:flex-none">
                  Command Centre
                </span>
                <button type="button" onClick={onOpenExplorer} className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-[10px] font-bold text-[var(--text-secondary)] transition hover:bg-[var(--surface)] sm:flex-none">
                  Intelligence Explorer <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
              <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                {refreshError ? (
                  <span className="text-[var(--warning)]" title={refreshError}>Data refresh needs attention</span>
                ) : lastRefreshedAt ? (
                  <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-[var(--positive)]" /> Updated {lastUpdatedLabel}</span>
                ) : (
                  <span>Waiting for data refresh</span>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 shadow-[var(--card-shadow)]">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {TIME_FILTERS.map((time) => (
              <button key={time} type="button" onClick={() => onTimeFilterChange(time)} aria-pressed={(filters.time || "Last 90 Days") === time}
                className={`rounded-lg px-3 py-2 text-[10px] font-extrabold transition ${(filters.time || "Last 90 Days") === time ? "bg-[var(--accent)] text-white shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"}`}>
                {time.replace("Last ", "")}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[9px] font-extrabold text-[var(--accent-strong)]">{activeFilterCount} active filters</span>}
            <span className="hidden text-[10px] font-semibold text-[var(--text-muted)] sm:inline">Filter the entire workspace</span>
          </div>
        </div>

        {filters.time === "Custom" && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <label className="flex flex-col gap-1 text-[9px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              From
              <input type="date" value={customStartDate} max={customEndDate || undefined} onChange={(event) => onCustomStartDateChange(event.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]" />
            </label>
            <label className="flex flex-col gap-1 text-[9px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              To
              <input type="date" value={customEndDate} min={customStartDate || undefined} max={new Date().toISOString().slice(0, 10)} onChange={(event) => onCustomEndDateChange(event.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]" />
            </label>
          </div>
        )}

        <IntelFilters filters={filters} setFilters={onFiltersChange} resultCount={intelligence.length} totalCount={totalSignalCount} />

        {globalSearchQuery && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/20 bg-[var(--accent-soft)] px-4 py-2.5">
            <p className="text-[11px] font-semibold text-[var(--text-primary)]">
              Search results for <strong>“{globalSearchQuery}”</strong> · {intelligence.length} matching signals
            </p>
            <button type="button" onClick={onClearSearch} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Clear search</button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metricCards.map((metric) => (
            <MetricCard key={metric.label} {...metric} />
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.35fr)_minmax(350px,.85fr)]">
          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
            <PanelTitle
              eyebrow="Latest intelligence"
              title="Strategic movements"
              detail={feedIntelligence.length > 0 ? "Source-published developments from the last seven days." : "Latest available developments in the selected intelligence window."}
              action={<button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">View explorer <ArrowRight className="h-3 w-3" /></button>}
            />
            {recentSignals.length > 0 ? (
              <div className="divide-y divide-[var(--border)]">
                {recentSignals.slice(0, 4).map((signal) => {
                  const type = normalizeSignalType(signal.type, signal.category, signal.pillar) || "Signal";
                  return (
                    <button key={signal.id} type="button" onClick={() => { onSelectCompetitor(signal.company.name, signal.type); onOpenExplorer(); }}
                      className="group flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Activity className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[9px] font-extrabold text-[var(--accent-strong)]">{type}</span>
                          <span className="text-[10px] font-semibold text-[var(--text-secondary)]">{signal.company.name}</span>
                          {signal.geography && <span className="text-[10px] text-[var(--text-muted)]">· {signal.geography}</span>}
                        </span>
                        <span className="mt-1.5 block text-[12px] font-extrabold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)]">{signal.title}</span>
                        <span className="mt-1 block line-clamp-2 text-[10px] leading-relaxed text-[var(--text-secondary)]">{signal.implication || signal.whyItMatters || signal.summary}</span>
                      </span>
                      <span className="hidden shrink-0 pt-1 text-[9px] font-semibold text-[var(--text-muted)] sm:block">{formatSignalDate(signal)}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="px-5 py-12 text-center">
                <Activity className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                <p className="mt-2 text-[12px] font-bold text-[var(--text-primary)]">No intelligence in this view</p>
                <p className="mt-1 text-[10px] text-[var(--text-secondary)]">Broaden the date range or clear one of the active filters.</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-1">
            <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
              <PanelTitle eyebrow="Signal landscape" title="Most active themes" detail="Based on signals currently in view." />
              <div className="space-y-3 px-5 py-4">
                {themeCounts.length > 0 ? themeCounts.slice(0, 5).map(([theme, count]) => (
                  <button key={theme} type="button" onClick={() => { onSelectSignal(theme); onOpenExplorer(); }} className="group w-full text-left">
                    <span className="mb-1.5 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)]">{theme}</span>
                      <span className="text-[10px] font-extrabold tabular-nums text-[var(--text-secondary)]">{count}</span>
                    </span>
                    <span className="block h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <span className="block h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${Math.max(4, (count / barMax) * 100)}%` }} />
                    </span>
                  </button>
                )) : <p className="text-[11px] text-[var(--text-secondary)]">No signal categories are available in this view.</p>}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
              <PanelTitle eyebrow="Data operations" title="Intelligence freshness" />
              <div className="grid grid-cols-2 gap-3 px-5 py-4">
                <div className="rounded-xl bg-[var(--surface-muted)] p-3">
                  <p className="text-[9px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Named sources</p>
                  <p className="mt-1 text-[22px] font-black tabular-nums text-[var(--text-primary)]">{sourceCount}</p>
                </div>
                <div className="rounded-xl bg-[var(--surface-muted)] p-3">
                  <p className="text-[9px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Last refresh</p>
                  <p className="mt-1 text-[16px] font-black tabular-nums text-[var(--text-primary)]">{lastUpdatedLabel}</p>
                </div>
                <div className="col-span-2 flex items-start gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5">
                  {refreshError ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--positive)]" />}
                  <p className="text-[10px] leading-relaxed text-[var(--text-secondary)]">{refreshError || (loading ? "RivalMap is refreshing the intelligence workspace." : "The workspace refreshes automatically when new data is available.")}</p>
                </div>
              </div>
            </section>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
          <PanelTitle
            eyebrow="Intelligence architecture"
            title="12 intelligence pillars"
            detail="Choose a pillar to open its closest existing intelligence workspace."
            action={<span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[9px] font-extrabold text-[var(--accent-strong)]">12 domains</span>}
          />
          <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {PILLARS.map((pillar, index) => {
              const Icon = pillar.icon;
              const content = (
                <>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--accent)]"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-extrabold text-[var(--text-primary)]">{String(index + 1).padStart(2, "0")} · {pillar.name}</span>
                    <span className="mt-1 block text-[9px] leading-relaxed text-[var(--text-secondary)]">{pillar.description}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                </>
              );
              return pillar.explore ? (
                <button key={pillar.name} type="button" onClick={onOpenExplorer} className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--accent)]/40 hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">{content}</button>
              ) : (
                <Link key={pillar.name} href={pillar.href || "/"} className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 transition hover:border-[var(--accent)]/40 hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">{content}</Link>
              );
            })}
          </div>
          <p className="px-5 pb-4 text-[10px] leading-relaxed text-[var(--text-muted)]">
            Pillar destinations are connected to the closest existing RivalMap modules. Individual pillar scores and permission-aware pillar drill-downs are not inferred from raw signals.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
            <PanelTitle eyebrow="Competitive activity" title="Competitors in focus" detail="Ranked by the number of matching signals in the selected view." action={<Link href="/competitors" className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">Competitor universe <ArrowRight className="h-3 w-3" /></Link>} />
            <div className="divide-y divide-[var(--border)]">
              {competitorRows.map((competitor, index) => (
                <button key={competitor.slug} type="button" onClick={() => { onSelectCompetitor(competitor.name); onOpenExplorer(); }} className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-[var(--surface-muted)]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)] text-[10px] font-black text-[var(--text-secondary)]">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-extrabold text-[var(--text-primary)]">{competitor.name}{competitor.isPrimary ? " · Primary" : ""}</span>
                    <span className="mt-0.5 block text-[9px] text-[var(--text-secondary)]">{competitor.revenue ? `Revenue reference: ${competitor.revenue}` : competitor.domain || "Competitor profile"}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[16px] font-black tabular-nums text-[var(--text-primary)]">{competitor.signalCount}</span>
                    <span className="text-[8px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Signals</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                </button>
              ))}
              {competitorRows.length === 0 && <p className="px-5 py-8 text-center text-[11px] text-[var(--text-secondary)]">No tracked competitors match the current intelligence view.</p>}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
            <PanelTitle eyebrow="Market context" title="Geographic activity" detail="Signals grouped by their recorded geography." action={<Globe2 className="h-4 w-4 text-[var(--accent)]" />} />
            <div className="space-y-3 px-5 py-4">
              {geographyCounts.length > 0 ? geographyCounts.map(([geography, count]) => (
                <button key={geography} type="button" onClick={() => { onFiltersChange({ ...filters, geography: [geography] }); onOpenExplorer(); }} className="group w-full text-left">
                  <span className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)]">{geography}</span>
                    <span className="text-[10px] font-extrabold tabular-nums text-[var(--text-secondary)]">{count} signals</span>
                  </span>
                  <span className="block h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <span className="block h-full rounded-full bg-[var(--accent-secondary)]" style={{ width: `${Math.max(4, (count / geoMax) * 100)}%` }} />
                  </span>
                </button>
              )) : <p className="text-[11px] text-[var(--text-secondary)]">Geography will appear when source records provide a location.</p>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <span className="text-[9px] text-[var(--text-muted)]">Counts reflect signals in the active view.</span>
                <button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">Explore intelligence <ArrowRight className="h-3 w-3" /></button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

// Keeps the KPI icon reference local without coupling the dashboard to a second icon package.
const Layers3Icon = Network;
