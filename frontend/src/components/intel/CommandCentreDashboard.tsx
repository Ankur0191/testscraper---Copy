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
  TrendingDown,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { FilterState, IntelligenceSignal } from "@/lib/types";
import { TIME_FILTERS } from "@/lib/constants";
import { inferSignalFunction, matchesNormalizedOption, normalizeSearchText, normalizeSignalType, parseSignalDate } from "@/lib/intelligence/normalization";
import IntelFilters from "@/components/intel/IntelFilters";
import CommandCentreVisuals from "@/components/intel/CommandCentreVisuals";
import ExecutiveCopilot from "@/components/intel/ExecutiveCopilot";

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
  allIntelligence: IntelligenceSignal[];
  dateBasis: "detected" | "event";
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

function MetricCard({ label, value, detail, icon: Icon, onClick, accent, trendLabel, trendPositive }: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  onClick?: () => void;
  accent: string;
  trendLabel?: string | null;
  trendPositive?: boolean | null;
}) {
  const content = (
    <div className="relative flex min-h-[92px] flex-col justify-between overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-7 -top-8 h-24 w-24 rounded-full blur-2xl opacity-40"
        style={{ background: accent }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-[11px] border"
          style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 26%, var(--border))`, background: `color-mix(in srgb, ${accent} 11%, var(--surface))` }}
        >
          <Icon className="h-4 w-4" strokeWidth={2.2} />
        </span>
        {trendLabel ? (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-black tabular-nums ${trendPositive === false ? "bg-[var(--negative-soft)] text-[var(--negative)]" : "bg-[var(--positive-soft)] text-[var(--positive)]"}`}>
            {trendPositive === false ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
            {trendLabel}
          </span>
        ) : onClick ? (
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] p-1.5 text-[var(--text-muted)] transition group-hover:text-[var(--accent)]">
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        ) : (
          <span className="mt-1 h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
        )}
      </div>
      <div className="relative mt-4">
        <p className="font-display text-[24px] font-black leading-none tracking-[-0.045em] tabular-nums text-[var(--text-primary)]">{value}</p>
        <p className="mt-1.5 text-[10px] font-extrabold tracking-tight text-[var(--text-primary)]">{label}</p>
        <p className="mt-0.5 line-clamp-1 text-[9px] leading-relaxed text-[var(--text-secondary)]">{detail}</p>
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

function IntelligenceOrbit({ signalCount, competitorCount, leadCategory, marketCount }: {
  signalCount: number;
  competitorCount: number;
  leadCategory: string;
  marketCount: number;
}) {
  return (
    <div className="relative mx-auto h-[142px] w-full max-w-[500px] lg:ml-auto lg:mr-0 lg:h-[154px]">
      <svg viewBox="0 0 560 260" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="rm-mountain-back" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#A8B9FF" stopOpacity=".82" />
            <stop offset="52%" stopColor="#8F86E8" stopOpacity=".56" />
            <stop offset="100%" stopColor="#F5A4C8" stopOpacity=".24" />
          </linearGradient>
          <linearGradient id="rm-mountain-front" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#DDE5FF" stopOpacity=".96" />
            <stop offset="50%" stopColor="#A2A8F4" stopOpacity=".7" />
            <stop offset="100%" stopColor="#6E62C8" stopOpacity=".42" />
          </linearGradient>
          <linearGradient id="rm-mountain-glow" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#F3A8C8" />
            <stop offset="45%" stopColor="#F8D6E6" />
            <stop offset="100%" stopColor="#A6B9FF" />
          </linearGradient>
        </defs>
        <circle cx="420" cy="96" r="94" fill="#FFFFFF" opacity=".12" />
        <path d="M0 224 L62 178 L102 196 L174 105 L222 158 L292 74 L341 136 L402 42 L449 114 L498 88 L560 160 L560 260 L0 260Z" fill="url(#rm-mountain-back)" />
        <path d="M0 236 L58 199 L103 213 L174 130 L211 170 L292 96 L332 152 L402 65 L444 127 L498 111 L560 183 L560 260 L0 260Z" fill="url(#rm-mountain-front)" />
        <path d="M147 136 L174 105 L195 137 L181 129 L174 115 L165 132Z M268 119 L292 74 L316 121 L295 104 L290 88 L280 111Z M382 92 L402 42 L430 100 L408 77 L402 56 L394 84Z" fill="#FFFFFF" opacity=".82" />
        <path d="M0 225 C95 212 114 221 180 204 S299 197 362 210 S481 197 560 185" fill="none" stroke="url(#rm-mountain-glow)" strokeWidth="2" opacity=".9" />
        <path d="M120 180 C192 138 248 156 310 132 S420 115 520 145" fill="none" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="3 7" opacity=".62" />
        <path d="M175 105 L230 160 L292 74 L345 137 L402 42 L455 128" fill="none" stroke="#FFFFFF" strokeWidth="1" opacity=".34" />
        {[{x:230,y:160},{x:292,y:74},{x:345,y:137},{x:402,y:42},{x:455,y:128},{x:520,y:145}].map((p,i)=>(
          <g key={i}><circle cx={p.x} cy={p.y} r="5" fill="#FFFFFF" opacity=".95"/><circle cx={p.x} cy={p.y} r="12" fill="none" stroke="#FFFFFF" opacity=".32"/></g>
        ))}
      </svg>

      <div className="absolute left-[2%] top-[16%] rounded-xl border border-white/25 bg-white/15 px-3 py-2 text-white shadow-lg backdrop-blur-md">
        <p className="text-[8px] font-black uppercase tracking-[0.15em] text-white/65">Market signal</p>
        <p className="mt-0.5 max-w-[135px] truncate text-[10px] font-extrabold">{leadCategory}</p>
      </div>
      <div className="absolute right-[1%] top-[8%] rounded-xl border border-white/25 bg-white/15 px-3 py-2 text-white shadow-lg backdrop-blur-md">
        <p className="text-[8px] font-black uppercase tracking-[0.15em] text-white/65">Signals in view</p>
        <p className="mt-0.5 text-[17px] font-black leading-none tabular-nums">{signalCount.toLocaleString()}</p>
      </div>
      <div className="absolute bottom-[4%] left-[16%] rounded-xl border border-white/25 bg-[#171033]/25 px-3 py-2 text-white shadow-lg backdrop-blur-md">
        <p className="text-[8px] font-black uppercase tracking-[0.15em] text-white/65">Competitive coverage</p>
        <p className="mt-0.5 text-[12px] font-extrabold">{competitorCount} tracked · {marketCount} markets</p>
      </div>
      <div className="absolute right-[18%] top-[49%] flex h-9 w-9 items-center justify-center rounded-full border border-white/70 bg-violet-300/35 shadow-[0_0_0_8px_rgba(255,255,255,.09),0_0_36px_rgba(196,181,253,.75)] backdrop-blur-sm">
        <span className="h-2.5 w-2.5 rounded-full bg-white" />
      </div>
    </div>
  );
}


type Growth = { label: string | null; positive: boolean | null };

function growthFromCounts(current: number, previous: number, hasBaseline: boolean): Growth {
  if (!hasBaseline) return { label: null, positive: null };
  if (previous === 0) return current > 0 ? { label: "NEW", positive: true } : { label: null, positive: null };
  const percentage = Math.round(((current - previous) / previous) * 100);
  return { label: `${percentage > 0 ? "+" : ""}${percentage}%`, positive: percentage >= 0 };
}

function comparisonRange(time: string | undefined, startValue: string, endValue: string) {
  const now = new Date();
  let start: Date;
  let end: Date;

  if (time === "Custom") {
    if (!startValue && !endValue) return null;
    end = endValue ? new Date(`${endValue}T23:59:59.999`) : now;
    start = startValue
      ? new Date(`${startValue}T00:00:00`)
      : new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else {
    const days = time === "Last 7 Days" ? 7 : time === "Last 30 Days" ? 30 : 90;
    end = now;
    start = new Date(now);
    start.setDate(start.getDate() - days);
    start.setHours(0, 0, 0, 0);
  }

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
  const duration = end.getTime() - start.getTime();
  return {
    start,
    end,
    previousStart: new Date(start.getTime() - duration),
    previousEnd: new Date(start.getTime() - 1),
  };
}

export default function CommandCentreDashboard({
  intelligence,
  allIntelligence,
  dateBasis,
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

  const comparison = useMemo(() => {
    const range = comparisonRange(filters.time, customStartDate, customEndDate);
    if (!range) return null;

    const query = normalizeSearchText(globalSearchQuery);
    const facetMatches = (signal: IntelligenceSignal) => {
      if (query) {
        const searchable = normalizeSearchText([
          signal.title, signal.summary, signal.company.name, signal.type, signal.category,
          signal.pillar, signal.geography, signal.businessLine, signal.source?.name,
        ].filter(Boolean).join(" "));
        if (!searchable.includes(query)) return false;
      }
      if (filters.competitor.length > 0 && !filters.competitor.some((selected) =>
        normalizeSearchText(selected) === normalizeSearchText(signal.company.name) ||
        normalizeSearchText(selected) === normalizeSearchText(signal.company.slug)
      )) return false;
      if (filters.signal.length > 0 && !filters.signal.some((selected) =>
        matchesNormalizedOption([signal.type, signal.category, signal.pillar], selected)
      )) return false;
      if (filters.geography.length > 0 && !filters.geography.some((selected) =>
        matchesNormalizedOption([signal.geography], selected)
      )) return false;
      if (filters.businessLine.length > 0 && !filters.businessLine.some((selected) =>
        matchesNormalizedOption([signal.businessLine], selected)
      )) return false;
      if (filters.function.length > 0 && !filters.function.some((selected) =>
        matchesNormalizedOption([signal.function, inferSignalFunction(signal)], selected)
      )) return false;
      return true;
    };

    const timestamp = (signal: IntelligenceSignal) => {
      const value = dateBasis === "detected"
        ? signal.detectedAt ?? signal.date
        : signal.source?.publishedAt ?? signal.date;
      return parseSignalDate(value);
    };

    const matching = allIntelligence.filter(facetMatches);
    const current = matching.filter((signal) => {
      const date = timestamp(signal);
      return date && date >= range.start && date <= range.end;
    });
    const previous = matching.filter((signal) => {
      const date = timestamp(signal);
      return date && date >= range.previousStart && date <= range.previousEnd;
    });

    return { current, previous, hasBaseline: true };
  }, [allIntelligence, dateBasis, filters, customStartDate, customEndDate, globalSearchQuery]);

  const comparisonCurrent = comparison?.current ?? intelligence;
  const comparisonPrevious = comparison?.previous ?? [];
  const hasGrowthBaseline = Boolean(comparison?.hasBaseline && comparisonPrevious.length > 0);
  const signalGrowth = growthFromCounts(intelligence.length, comparisonPrevious.length, hasGrowthBaseline);
  const currentCategories = new Set(comparisonCurrent.map((signal) => normalizeSignalType(signal.type, signal.category, signal.pillar) || "Other"));
  const previousCategories = new Set(comparisonPrevious.map((signal) => normalizeSignalType(signal.type, signal.category, signal.pillar) || "Other"));
  const categoryGrowth = growthFromCounts(currentCategories.size, previousCategories.size, hasGrowthBaseline);
  const currentMarkets = new Set(comparisonCurrent.map((signal) => signal.geography?.trim()).filter(Boolean));
  const previousMarkets = new Set(comparisonPrevious.map((signal) => signal.geography?.trim()).filter(Boolean));
  const marketGrowth = growthFromCounts(currentMarkets.size, previousMarkets.size, hasGrowthBaseline);
  const trackedSlugs = new Set(competitors.filter((competitor) => competitor.isTracked && !competitor.isPrimary).map((competitor) => competitor.slug));
  const activeCompetitorsNow = new Set(comparisonCurrent.filter((signal) => trackedSlugs.has(signal.company.slug)).map((signal) => signal.company.slug));
  const activeCompetitorsPrevious = new Set(comparisonPrevious.filter((signal) => trackedSlugs.has(signal.company.slug)).map((signal) => signal.company.slug));
  const activeCompetitorGrowth = growthFromCounts(activeCompetitorsNow.size, activeCompetitorsPrevious.size, hasGrowthBaseline);
  const periodLabel = filters.time === "Custom"
    ? "the previous matching custom window"
    : `the previous ${(filters.time || "selected period").replace("Last ", "").toLowerCase()} window`;

  const competitorRows = useMemo(() => {
    const counts = new Map<string, number>();
    const previousCounts = new Map<string, number>();
    intelligence.forEach((signal) => counts.set(signal.company.slug, (counts.get(signal.company.slug) ?? 0) + 1));
    comparisonPrevious.forEach((signal) => previousCounts.set(signal.company.slug, (previousCounts.get(signal.company.slug) ?? 0) + 1));
    return competitors
      .map((competitor) => {
        const signalCount = counts.get(competitor.slug) ?? 0;
        const growth = growthFromCounts(signalCount, previousCounts.get(competitor.slug) ?? 0, hasGrowthBaseline);
        return { ...competitor, signalCount, growthLabel: growth.label, growthPositive: growth.positive };
      })
      .filter((competitor) => competitor.isTracked && competitor.signalCount > 0)
      .sort((a, b) => b.signalCount - a.signalCount || a.name.localeCompare(b.name))
      .slice(0, 5);
  }, [competitors, intelligence, comparisonPrevious, hasGrowthBaseline]);

  const pillarStats = useMemo(() => {
    const stats = new Map<string, { current: number; previous: number; growth: Growth }>();
    PILLARS.forEach((pillar) => {
      const key = normalizeSearchText(pillar.name);
      const current = comparisonCurrent.filter((signal) => normalizeSearchText(signal.pillar || "") === key).length;
      const previous = comparisonPrevious.filter((signal) => normalizeSearchText(signal.pillar || "") === key).length;
      stats.set(key, { current, previous, growth: growthFromCounts(current, previous, hasGrowthBaseline) });
    });
    return stats;
  }, [comparisonCurrent, comparisonPrevious, hasGrowthBaseline]);

  const metricCards = [
    { label: "Signals in view", value: intelligence.length.toLocaleString(), detail: loading ? "Refreshing live intelligence" : `Compared with ${periodLabel} before this window`, icon: Activity, onClick: onOpenExplorer, accent: "var(--chart-1)", trendLabel: signalGrowth.label, trendPositive: signalGrowth.positive },
    { label: "Tracked competitors", value: trackedCompetitorCount.toLocaleString(), detail: `${activeCompetitorsNow.size} tracked competitors active in this period`, icon: Building2, accent: "var(--chart-2)", trendLabel: activeCompetitorGrowth.label, trendPositive: activeCompetitorGrowth.positive },
    { label: "Signal categories", value: themeCounts.length.toLocaleString(), detail: "Distinct categories represented in this view", icon: Layers3, accent: "var(--chart-3)", trendLabel: categoryGrowth.label, trendPositive: categoryGrowth.positive },
    { label: "Markets represented", value: geographyCount.toLocaleString(), detail: "Distinct reported geographies in this view", icon: Globe2, accent: "var(--chart-4)", trendLabel: marketGrowth.label, trendPositive: marketGrowth.positive },
  ];

  const chartColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
  const primaryCompany = competitors.find((competitor) => competitor.isPrimary);
  const lastUpdatedLabel = formatRefreshTime(lastRefreshedAt);

  return (
    <div className="min-h-full bg-[var(--background)] px-3 py-3 sm:px-4 lg:px-5 lg:py-3">
      <div className="mx-auto max-w-[1720px] space-y-3">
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
          <div className="relative grid items-center gap-1 px-4 py-3 sm:px-5 lg:min-h-[158px] lg:grid-cols-[minmax(0,1.18fr)_minmax(280px,.82fr)] lg:px-6 lg:py-3">
            <div className="min-w-0 py-0.5">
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
              <p className="mt-2 max-w-[680px] text-[11px] leading-[1.5] text-white/75 sm:text-[12px]">
                See the movements shaping your competitive landscape. Connect market signals, competitor activity and strategic context in one place.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[9px] font-bold text-white/90 backdrop-blur-sm">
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
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-[10px] font-black text-slate-900 shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                  Explore intelligence <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/65">
                  {refreshError ? <ShieldAlert className="h-3.5 w-3.5 text-amber-300" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                  {refreshError ? "Data refresh needs attention" : lastRefreshedAt ? `Updated ${lastUpdatedLabel}` : "Waiting for first refresh"}
                </span>
              </div>
            </div>
            <div className="relative hidden min-w-0 lg:block">
              <IntelligenceOrbit signalCount={intelligence.length} competitorCount={trackedCompetitorCount} leadCategory={themeCounts[0]?.[0] || "Signal landscape"} marketCount={geographyCount} />
            </div>
          </div>
          <div className="relative flex items-center justify-between border-t border-white/10 bg-black/10 px-4 py-1.5 sm:px-5 lg:px-6">
            <span className="text-[9px] font-bold uppercase tracking-[0.19em] text-white/55">RivalMap · Intelligence across 12 pillars</span>
            <span className="inline-flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.13em] text-white/70"><Target className="h-3.5 w-3.5" /> Strategic clarity</span>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 shadow-[var(--card-shadow)]">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {TIME_FILTERS.map((time) => (
              <button key={time} type="button" onClick={() => onTimeFilterChange(time)} aria-pressed={(filters.time || "Last 90 Days") === time}
                className={`rounded-lg px-2.5 py-1.5 text-[9px] font-extrabold transition ${(filters.time || "Last 90 Days") === time ? "bg-[var(--accent)] text-white shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"}`}>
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

        <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
          <CommandCentreVisuals
            intelligence={intelligence}
            themeCounts={themeCounts}
            competitorRows={competitorRows}
            geographyCounts={geographyCounts}
            onSelectSignal={(signal) => { onSelectSignal(signal); onOpenExplorer(); }}
            onSelectCompetitor={(name) => { onSelectCompetitor(name); onOpenExplorer(); }}
            onSelectGeography={(geography) => {
              onFiltersChange({ ...filters, geography: [geography] });
              onOpenExplorer();
            }}
            onOpenExplorer={onOpenExplorer}
          />
          <ExecutiveCopilot
            intelligence={intelligence}
            recentSignals={recentSignals}
            themeCounts={themeCounts}
            competitorRows={competitorRows}
            geographyCounts={geographyCounts}
            onSelectCompetitor={onSelectCompetitor}
            onOpenExplorer={onOpenExplorer}
          />
        </div>

        <section className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.35fr)_minmax(350px,.85fr)]">
          <div className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
            <PanelTitle
              eyebrow="Latest intelligence"
              title="Strategic movements"
              detail={feedIntelligence.length > 0 ? "Source-published developments from the last seven days." : "Latest available developments in the selected intelligence window."}
              action={<button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">View explorer <ArrowRight className="h-3 w-3" /></button>}
            />
            {recentSignals.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 xl:grid-cols-4">
                {recentSignals.slice(0, 4).map((signal, index) => {
                  const type = normalizeSignalType(signal.type, signal.category, signal.pillar) || "Signal";
                  const accent = chartColors[index % chartColors.length];
                  return (
                    <button
                      key={signal.id}
                      type="button"
                      onClick={() => { onSelectCompetitor(signal.company.name, signal.type); onOpenExplorer(); }}
                      className="group min-w-0 rounded-[15px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]/45 hover:bg-[var(--surface)] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex max-w-[68%] items-center gap-1.5 truncate rounded-full px-2 py-1 text-[8px] font-black" style={{ color: accent, background: `color-mix(in srgb, ${accent} 12%, var(--surface))` }}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
                          {type}
                        </span>
                        <span className="shrink-0 text-[8px] font-semibold text-[var(--text-muted)]">{formatSignalDate(signal)}</span>
                      </div>
                      <p className="mt-3 text-[9px] font-extrabold text-[var(--text-secondary)]">{signal.company.name}{signal.geography ? ` · ${signal.geography}` : ""}</p>
                      <p className="mt-1.5 line-clamp-2 text-[11px] font-extrabold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)]">{signal.title}</p>
                      <p className="mt-2 line-clamp-2 text-[9px] leading-relaxed text-[var(--text-secondary)]">{signal.implication || signal.whyItMatters || signal.summary || "Open the source record for more context."}</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-[9px] font-extrabold text-[var(--accent)]">Inspect movement <ArrowUpRight className="h-3 w-3" /></span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="px-5 py-10 text-center">
                <Activity className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                <p className="mt-2 text-[11px] font-bold text-[var(--text-primary)]">No recent movements in this view</p>
                <p className="mt-1 text-[9px] text-[var(--text-secondary)]">Broaden the date range or clear one of the active filters.</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4">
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
          <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 xl:grid-cols-6 xl:gap-3">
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
                  <div className="mt-3 min-w-0">
                    <span className="block min-h-[30px] text-[10px] font-extrabold leading-snug tracking-tight text-[var(--text-primary)]">{pillar.name}</span>
                    <span className="mt-1 block text-[8px] leading-relaxed text-[var(--text-secondary)]">{pillar.description}</span>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--border)] pt-2.5">
                    <span className="text-[15px] font-black tabular-nums text-[var(--text-primary)]">{pillarStats.get(normalizeSearchText(pillar.name))?.current ? pillarStats.get(normalizeSearchText(pillar.name))?.current.toLocaleString() : "—"}</span>
                    {pillarStats.get(normalizeSearchText(pillar.name))?.growth.label ? (
                      <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black tabular-nums ${pillarStats.get(normalizeSearchText(pillar.name))?.growth.positive === false ? "bg-[var(--negative-soft)] text-[var(--negative)]" : "bg-[var(--positive-soft)] text-[var(--positive)]"}`}>
                        {pillarStats.get(normalizeSearchText(pillar.name))?.growth.label}
                      </span>
                    ) : (
                      <span className="text-[8px] font-semibold text-[var(--text-muted)]">linked signals</span>
                    )}
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
                  </div>
                </>
              );
              const className = "group relative flex min-h-[156px] min-w-0 flex-col overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left shadow-[var(--card-shadow)] transition duration-200 hover:-translate-y-1 hover:border-[var(--accent)]/45 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
              return pillar.explore ? (
                <button key={pillar.name} type="button" onClick={onOpenExplorer} className={className}>{content}</button>
              ) : (
                <Link key={pillar.name} href={pillar.href || "/"} className={className}>{content}</Link>
              );
            })}
          </div>
          <p className="px-5 pb-4 text-[10px] leading-relaxed text-[var(--text-muted)]">
            Counts reflect records whose source data explicitly maps to each pillar. Unmapped pillars remain unscored; no synthetic pillar scores are created.
          </p>
        </section>


      </div>
    </div>
  );
}

