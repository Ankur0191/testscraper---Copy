"use client";

import { useMemo, type ReactNode } from "react";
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
  Layers3,
  RadioTower,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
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
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)]/80 px-5 py-4 sm:px-6">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">
            <span className="h-1 w-4 rounded-full bg-[var(--accent)]" />
            {eyebrow}
          </p>
        )}
        <h2 className="text-[16px] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">{title}</h2>
        {detail && <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-[var(--text-secondary)]">{detail}</p>}
      </div>
      {action}
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon, onClick, accent }: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  onClick?: () => void;
  accent: string;
}) {
  const content = (
    <div className="relative flex min-h-[126px] flex-col justify-between overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-7 -top-8 h-24 w-24 rounded-full blur-2xl opacity-40"
        style={{ background: accent }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-[14px] border"
          style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 26%, var(--border))`, background: `color-mix(in srgb, ${accent} 11%, var(--surface))` }}
        >
          <Icon className="h-[19px] w-[19px]" strokeWidth={2.2} />
        </span>
        {onClick ? (
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] p-1.5 text-[var(--text-muted)] transition group-hover:text-[var(--accent)]">
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        ) : (
          <span className="mt-1 h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
        )}
      </div>
      <div className="relative mt-4">
        <p className="font-display text-[30px] font-black leading-none tracking-[-0.045em] tabular-nums text-[var(--text-primary)]">{value}</p>
        <p className="mt-2 text-[11px] font-extrabold tracking-tight text-[var(--text-primary)]">{label}</p>
        <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-secondary)]">{detail}</p>
      </div>
    </div>
  );

  const className = "group relative min-w-0 overflow-hidden rounded-[20px] border border-[var(--border)] border-t-[3px] bg-[var(--surface)] p-4 text-left shadow-[var(--card-shadow)] transition duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
  return onClick ? (
    <button type="button" onClick={onClick} className={className} style={{ borderTopColor: accent }}>{content}</button>
  ) : (
    <div className={className} style={{ borderTopColor: accent }}>{content}</div>
  );
}

const ORBIT_NODES = [
  [180, 18], [236, 34], [279, 78], [292, 128], [267, 179], [222, 215],
  [180, 230], [126, 215], [81, 179], [68, 128], [81, 78], [124, 34],
] as const;

function IntelligenceOrbit({ signalCount, competitorCount }: { signalCount: number; competitorCount: number }) {
  return (
    <div className="relative mx-auto h-[220px] w-full max-w-[390px] sm:h-[245px] lg:ml-auto lg:mr-0">
      <div className="absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: "rgba(255,255,255,.13)" }} />
      <svg viewBox="0 0 360 250" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <circle cx="180" cy="126" r="105" fill="none" stroke="rgba(255,255,255,.16)" strokeWidth="1" strokeDasharray="3 7" />
        <circle cx="180" cy="126" r="85" fill="rgba(255,255,255,.045)" stroke="rgba(255,255,255,.34)" strokeWidth="1.2" />
        <ellipse cx="180" cy="126" rx="36" ry="85" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="1" />
        <ellipse cx="180" cy="126" rx="67" ry="85" fill="none" stroke="rgba(255,255,255,.17)" strokeWidth="1" />
        <path d="M96 126 C118 91 242 91 264 126 C242 161 118 161 96 126Z" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="1" />
        <path d="M102 105 C139 121 221 121 258 105 M102 147 C139 131 221 131 258 147" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="1" />
        {ORBIT_NODES.map(([x, y], index) => (
          <g key={index}>
            <line x1="180" y1="126" x2={x} y2={y} stroke="rgba(255,255,255,.17)" strokeWidth="1" />
            <circle cx={x} cy={y} r={index % 3 === 0 ? 4 : 2.8} fill={index % 3 === 0 ? "#FFFFFF" : "rgba(255,255,255,.72)"} />
            {index % 3 === 0 && <circle cx={x} cy={y} r="8" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1" />}
          </g>
        ))}
        <circle cx="180" cy="126" r="55" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.35)" strokeWidth="1" />
        <circle cx="180" cy="126" r="43" fill="rgba(255,255,255,.08)" />
      </svg>
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center">
        <span className="mb-1 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white">
          <Sparkles className="h-4 w-4" />
        </span>
        <span className="font-display text-[34px] font-black leading-none tracking-[-0.055em] text-white">{signalCount.toLocaleString()}</span>
        <span className="mt-1 text-[8px] font-black uppercase tracking-[0.2em] text-white/70">Signals in view</span>
      </div>
      <div className="absolute right-1 top-8 rounded-xl border border-white/20 bg-slate-950/20 px-3 py-2 backdrop-blur-md">
        <p className="text-[8px] font-bold uppercase tracking-[0.16em] text-white/60">Tracked universe</p>
        <p className="mt-0.5 text-[17px] font-black leading-none text-white">{competitorCount.toLocaleString()} <span className="text-[9px] font-semibold text-white/65">companies</span></p>
      </div>
      <div className="absolute bottom-4 left-2 rounded-xl border border-white/20 bg-slate-950/20 px-3 py-2 backdrop-blur-md">
        <p className="text-[8px] font-bold uppercase tracking-[0.16em] text-white/60">Intelligence architecture</p>
        <p className="mt-0.5 text-[12px] font-extrabold text-white">12 connected pillars</p>
      </div>
      <div className="absolute right-6 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_18px_5px_rgba(255,255,255,.45)]" />
    </div>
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
    { label: "Signals in view", value: intelligence.length.toLocaleString(), detail: loading ? "Refreshing intelligence" : "Within the selected time window", icon: Activity, onClick: onOpenExplorer, accent: "var(--chart-1)" },
    { label: "Tracked competitors", value: trackedCompetitorCount.toLocaleString(), detail: "Competitors monitored in this workspace", icon: Building2, accent: "var(--chart-2)" },
    { label: "Signal categories", value: themeCounts.length.toLocaleString(), detail: "Distinct categories represented in this view", icon: Layers3, accent: "var(--chart-3)" },
    { label: "Markets represented", value: geographyCount.toLocaleString(), detail: "Geographies present in matching signals", icon: Globe2, accent: "var(--chart-4)" },
  ];

  const barMax = Math.max(1, ...themeCounts.map(([, count]) => count));
  const geoMax = Math.max(1, ...geographyCounts.map(([, count]) => count));
  const chartColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
  const primaryCompany = competitors.find((competitor) => competitor.isPrimary);
  const lastUpdatedLabel = formatRefreshTime(lastRefreshedAt);

  return (
    <div className="min-h-full bg-[var(--background)] px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      <div className="mx-auto max-w-[1720px] space-y-4">
        <section
          className="relative isolate overflow-hidden rounded-[28px] border border-white/10 shadow-[0_22px_60px_rgba(20,31,56,.18)]"
          style={{
            background: "linear-gradient(118deg, color-mix(in srgb, var(--accent-strong) 48%, #101827), color-mix(in srgb, var(--accent) 42%, #111b2b) 58%, color-mix(in srgb, var(--accent-secondary) 48%, #101827))",
          }}
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50" style={{
            backgroundImage: "radial-gradient(circle at 18% 12%, rgba(255,255,255,.18), transparent 26%), radial-gradient(circle at 84% 42%, rgba(255,255,255,.14), transparent 30%), linear-gradient(135deg, transparent 38%, rgba(255,255,255,.06) 100%)",
          }} />
          <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-28 h-72 w-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -left-14 -top-20 h-52 w-52 rounded-full border border-white/10" />
          <div className="relative grid items-center gap-2 px-5 py-6 sm:px-7 lg:min-h-[268px] lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)] lg:px-9 lg:py-5">
            <div className="min-w-0 py-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-white backdrop-blur-sm">
                  <span className={`h-1.5 w-1.5 rounded-full ${loading ? "animate-pulse bg-amber-300" : refreshError ? "bg-amber-300" : "bg-emerald-300"}`} />
                  Executive intelligence
                </span>
                <span className="text-[10px] font-semibold text-white/65">
                  {loading ? "Refreshing workspace" : refreshError ? "Refresh needs attention" : "Your intelligence command centre"}
                </span>
              </div>
              <h1 className="mt-5 max-w-[700px] font-display text-[clamp(31px,4vw,52px)] font-black leading-[.99] tracking-[-0.06em] text-white">
                The Advantage of
                <span className="mt-1 block text-white/75">Knowing More.</span>
              </h1>
              <p className="mt-4 max-w-[560px] text-[13px] leading-[1.7] text-white/75 sm:text-[14px]">
                See the movements shaping your competitive landscape. Connect market signals, competitor activity and strategic context in one place.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[10px] font-bold text-white/90 backdrop-blur-sm">
                  <CalendarClock className="h-3.5 w-3.5 text-white/65" />
                  {filters.time || "Last 90 Days"}
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[10px] font-bold text-white/90 backdrop-blur-sm">
                  <RadioTower className="h-3.5 w-3.5 text-white/65" />
                  {sourceCount} sources represented
                </span>
                {primaryCompany && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[10px] font-bold text-white/90 backdrop-blur-sm">
                    <Building2 className="h-3.5 w-3.5 text-white/65" />
                    {primaryCompany.name}
                  </span>
                )}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[11px] font-black text-slate-900 shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                  Explore intelligence <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/65">
                  {refreshError ? <ShieldAlert className="h-3.5 w-3.5 text-amber-300" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                  {refreshError ? "Data refresh needs attention" : lastRefreshedAt ? `Updated ${lastUpdatedLabel}` : "Waiting for first refresh"}
                </span>
              </div>
            </div>
            <div className="relative hidden min-w-0 lg:block">
              <IntelligenceOrbit signalCount={intelligence.length} competitorCount={trackedCompetitorCount} />
            </div>
          </div>
          <div className="relative flex items-center justify-between border-t border-white/10 bg-black/10 px-5 py-2.5 sm:px-7 lg:px-9">
            <span className="text-[9px] font-bold uppercase tracking-[0.19em] text-white/55">RivalMap · Intelligence across 12 pillars</span>
            <span className="inline-flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.13em] text-white/70"><Target className="h-3.5 w-3.5" /> Strategic clarity</span>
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

        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2 px-1">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">The landscape at a glance</p>
              <h2 className="mt-1 text-[17px] font-extrabold tracking-[-0.03em] text-[var(--text-primary)]">Your intelligence snapshot</h2>
            </div>
            <span className="text-[10px] font-semibold text-[var(--text-muted)]">Metrics reflect the active filters</span>
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metricCards.map((metric) => (
              <MetricCard key={metric.label} {...metric} />
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.35fr)_minmax(350px,.85fr)]">
          <div className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
            <PanelTitle
              eyebrow="Latest intelligence"
              title="Strategic movements"
              detail={feedIntelligence.length > 0 ? "Source-published developments from the last seven days." : "Latest available developments in the selected intelligence window."}
              action={<button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">View explorer <ArrowRight className="h-3 w-3" /></button>}
            />
            {recentSignals.length > 0 ? (
              <div className="divide-y divide-[var(--border)]/80">
                {recentSignals.slice(0, 4).map((signal) => {
                  const type = normalizeSignalType(signal.type, signal.category, signal.pillar) || "Signal";
                  return (
                    <button key={signal.id} type="button" onClick={() => { onSelectCompetitor(signal.company.name, signal.type); onOpenExplorer(); }}
                      className="group relative flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]">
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
            <section className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
              <PanelTitle eyebrow="Signal landscape" title="Most active themes" detail="Based on signals currently in view." />
              <div className="space-y-4 px-5 py-5">
                {themeCounts.length > 0 ? themeCounts.slice(0, 5).map(([theme, count], index) => {
                  const share = intelligence.length ? Math.round((count / intelligence.length) * 100) : 0;
                  const color = chartColors[index % chartColors.length];
                  return (
                    <button key={theme} type="button" onClick={() => { onSelectSignal(theme); onOpenExplorer(); }} className="group w-full text-left">
                      <span className="mb-2 flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: color }} />
                          <span className="truncate text-[11px] font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent)]">{theme}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-[11px] font-black tabular-nums text-[var(--text-primary)]">{count}</span>
                          <span className="text-[9px] font-semibold tabular-nums text-[var(--text-muted)]">{share}%</span>
                        </span>
                      </span>
                      <span className="block h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, (count / barMax) * 100)}%`, background: color }} />
                      </span>
                    </button>
                  );
                }) : <p className="text-[11px] text-[var(--text-secondary)]">No signal categories are available in this view.</p>}
                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                  <span className="text-[9px] font-semibold text-[var(--text-muted)]">Signal distribution by category</span>
                  <button type="button" onClick={onOpenExplorer} className="text-[10px] font-extrabold text-[var(--accent)] hover:underline">Explore <ArrowRight className="ml-1 inline h-3 w-3" /></button>
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
              <PanelTitle eyebrow="Data operations" title="Intelligence freshness" />
              <div className="space-y-3 px-5 py-5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><RadioTower className="h-4 w-4" /></span>
                    <p className="mt-3 text-[24px] font-black leading-none tabular-nums text-[var(--text-primary)]">{sourceCount}</p>
                    <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">Named sources</p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--info-soft)] text-[var(--info)]"><Globe2 className="h-4 w-4" /></span>
                    <p className="mt-3 text-[24px] font-black leading-none tabular-nums text-[var(--text-primary)]">{geographyCount}</p>
                    <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">Markets represented</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${refreshError ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--positive-soft)] text-[var(--positive)]"}`}>
                    {refreshError ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold text-[var(--text-primary)]">{refreshError ? "Refresh needs attention" : loading ? "Refreshing intelligence" : "Intelligence is up to date"}</p>
                    <p className="mt-0.5 text-[9px] leading-relaxed text-[var(--text-secondary)]">{refreshError || (lastRefreshedAt ? `Last refreshed at ${lastUpdatedLabel}` : "Waiting for the first refresh")}</p>
                  </div>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${refreshError ? "bg-[var(--warning)]" : loading ? "animate-pulse bg-[var(--info)]" : "bg-[var(--positive)]"}`} />
                </div>
              </div>
            </section>
          </div>
        </section>

        <section className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
          <PanelTitle
            eyebrow="Intelligence architecture"
            title="12 intelligence pillars"
            detail="Choose a pillar to open its closest existing intelligence workspace."
            action={<span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[9px] font-extrabold text-[var(--accent-strong)]">12 domains</span>}
          />
          <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 xl:grid-cols-4 xl:gap-3">
            {PILLARS.map((pillar, index) => {
              const Icon = pillar.icon;
              const color = chartColors[index % chartColors.length];
              const content = (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[14px] border" style={{ color, borderColor: `color-mix(in srgb, ${color} 22%, var(--border))`, background: `color-mix(in srgb, ${color} 10%, var(--surface))` }}>
                      <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
                    </span>
                    <span className="text-[9px] font-black tabular-nums tracking-[0.12em] text-[var(--text-muted)]">{String(index + 1).padStart(2, "0")} <span className="opacity-50">/ 12</span></span>
                  </div>
                  <div className="mt-4 min-w-0">
                    <span className="block text-[11px] font-extrabold leading-snug tracking-tight text-[var(--text-primary)]">{pillar.name}</span>
                    <span className="mt-1.5 block text-[9px] leading-relaxed text-[var(--text-secondary)]">{pillar.description}</span>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <span className="h-1 w-9 rounded-full" style={{ background: color }} />
                    <ChevronRight className="h-4 w-4 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
                  </div>
                </>
              );
              const className = "group relative flex min-h-[142px] min-w-0 flex-col overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left shadow-[var(--card-shadow)] transition duration-200 hover:-translate-y-1 hover:border-[var(--accent)]/45 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
              return pillar.explore ? (
                <button key={pillar.name} type="button" onClick={onOpenExplorer} className={className}>{content}</button>
              ) : (
                <Link key={pillar.name} href={pillar.href || "/"} className={className}>{content}</Link>
              );
            })}
          </div>
          <p className="px-5 pb-4 text-[10px] leading-relaxed text-[var(--text-muted)]">
            Pillar destinations are connected to the closest existing RivalMap modules. Individual pillar scores and permission-aware pillar drill-downs are not inferred from raw signals.
          </p>
        </section>

        <section className="space-y-3">
          <div className="px-1">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">Competitive context</p>
            <h2 className="mt-1 text-[17px] font-extrabold tracking-[-0.03em] text-[var(--text-primary)]">Where the landscape is moving</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
            <PanelTitle eyebrow="Competitive activity" title="Competitors in focus" detail="Ranked by the number of matching signals in the selected view." action={<Link href="/competitors" className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">Competitor universe <ArrowRight className="h-3 w-3" /></Link>} />
            <div className="divide-y divide-[var(--border)]">
              {competitorRows.map((competitor, index) => (
                <button key={competitor.slug} type="button" onClick={() => { onSelectCompetitor(competitor.name); onOpenExplorer(); }} className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-[var(--surface-muted)]">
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

          <div className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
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
          </div>
        </section>
      </div>
    </div>
  );
}

