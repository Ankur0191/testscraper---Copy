"use client";

import { useMemo, useState } from "react";
import { Activity, ArrowUpRight, BarChart3, Globe2, PieChart } from "lucide-react";
import type { IntelligenceSignal } from "@/lib/types";
import { normalizeSearchText, parseSignalDate } from "@/lib/intelligence/normalization";

type CountEntry = [string, number];
type CompetitorEntry = { slug: string; name: string; signalCount: number; isPrimary?: boolean; growthLabel?: string | null; growthPositive?: boolean | null };

type Props = {
  intelligence: IntelligenceSignal[];
  chartIntelligence: IntelligenceSignal[];
  dateBasis: "detected" | "event";
  themeCounts: CountEntry[];
  competitorRows: CompetitorEntry[];
  geographyCounts: CountEntry[];
  onSelectSignal: (type: string) => void;
  onSelectCompetitor: (name: string) => void;
  onSelectGeography: (geography: string) => void;
  onOpenExplorer: () => void;
};

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function PanelHeader({ eyebrow, title, detail, action }: {
  eyebrow: string;
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="mb-1 text-[9px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">{eyebrow}</p>
        <h2 className="text-[16px] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">{title}</h2>
        <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-secondary)]">{detail}</p>
      </div>
      {action}
    </div>
  );
}

type TrendKey = "signals" | "moves" | "opportunities" | "risks";

const TREND_SERIES: Array<{ key: TrendKey; label: string; color: string }> = [
  { key: "signals", label: "All signals", color: "var(--chart-1)" },
  { key: "moves", label: "Competitor moves", color: "var(--chart-2)" },
  { key: "opportunities", label: "Opportunities", color: "var(--chart-3)" },
  { key: "risks", label: "Strategic risks", color: "var(--chart-4)" },
];

function movementText(signal: IntelligenceSignal) {
  return normalizeSearchText([
    signal.type, signal.category, signal.pillar, signal.title, signal.summary,
    signal.implication, signal.whyItMatters,
  ].filter(Boolean).join(" "));
}

function matchesMove(signal: IntelligenceSignal) {
  return /acquisition|acquire|merger|m&a|expansion|expand|launch|partnership|new facility|capacity|contract|investment|market entry|new service|product launch|leadership appointment/.test(movementText(signal));
}

function matchesOpportunity(signal: IntelligenceSignal) {
  return /opportunit|partnership|expansion|growth|market entry|new service|capacity|demand|investment|contract win|new product/.test(movementText(signal));
}

function matchesRisk(signal: IntelligenceSignal) {
  return /risk|threat|regulat|compliance|lawsuit|penalty|investigation|sanction|pricing pressure|disruption|recall|cyber|security|litigation|fine|exposure/.test(movementText(signal));
}

function smoothLine(points: Array<{ x: number; y: number }>) {
  if (!points.length) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const middle = (previous.x + current.x) / 2;
    path += ` C ${middle} ${previous.y}, ${middle} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

function SignalActivityChart({
  intelligence,
  chartIntelligence,
  dateBasis,
  onOpenExplorer,
}: {
  intelligence: IntelligenceSignal[];
  chartIntelligence: IntelligenceSignal[];
  dateBasis: "detected" | "event";
  onOpenExplorer: () => void;
}) {
  const [visibleSeries, setVisibleSeries] = useState<TrendKey[]>(["signals", "moves", "opportunities", "risks"]);

  const buckets = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    const dayMs = 24 * 60 * 60 * 1000;
    const days = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
    const counts: Record<TrendKey, number[]> = {
      signals: Array.from({ length: 30 }, () => 0),
      moves: Array.from({ length: 30 }, () => 0),
      opportunities: Array.from({ length: 30 }, () => 0),
      risks: Array.from({ length: 30 }, () => 0),
    };

    chartIntelligence.forEach((signal) => {
      const rawDate = dateBasis === "detected"
        ? signal.detectedAt ?? signal.date
        : signal.source?.publishedAt ?? signal.date;
      const parsed = parseSignalDate(rawDate);
      if (!parsed) return;
      const date = new Date(parsed);
      date.setHours(0, 0, 0, 0);
      const index = Math.floor((date.getTime() - start.getTime()) / dayMs);
      if (index < 0 || index >= 30) return;
      counts.signals[index] += 1;
      if (matchesMove(signal)) counts.moves[index] += 1;
      if (matchesOpportunity(signal)) counts.opportunities[index] += 1;
      if (matchesRisk(signal)) counts.risks[index] += 1;
    });

    return days.map((date, index) => ({
      date,
      label: date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
      ...Object.fromEntries(Object.entries(counts).map(([key, values]) => [key, values[index]])) as Record<TrendKey, number>,
    }));
  }, [chartIntelligence, dateBasis]);

  const active = TREND_SERIES.filter((series) => visibleSeries.includes(series.key));
  const maximum = Math.max(1, ...buckets.flatMap((bucket) => active.map((series) => bucket[series.key])));
  const yMax = Math.max(4, Math.ceil(maximum / 4) * 4);
  const xStart = 48;
  const xEnd = 780;
  const yTop = 20;
  const yBottom = 216;
  const chartHeight = yBottom - yTop;
  const pointsBySeries = Object.fromEntries(active.map((series) => [
    series.key,
    buckets.map((bucket, index) => ({
      x: xStart + (index * (xEnd - xStart)) / 29,
      y: yBottom - (bucket[series.key] / yMax) * chartHeight,
      value: bucket[series.key],
      date: bucket.label,
    })),
  ])) as Record<TrendKey, Array<{ x: number; y: number; value: number; date: string }>>;
  const hasData = buckets.some((bucket) => bucket.signals > 0);
  const totals = Object.fromEntries(TREND_SERIES.map((series) => [
    series.key,
    buckets.reduce((sum, bucket) => sum + bucket[series.key], 0),
  ])) as Record<TrendKey, number>;

  const toggleSeries = (key: TrendKey) => {
    setVisibleSeries((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]);
  };

  return (
    <section className="relative overflow-hidden rounded-[19px] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--card-shadow)] sm:p-4">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[var(--accent-soft)] opacity-55 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <PanelHeader eyebrow="Market movement · 30 days" title="Intelligence activity" detail="Daily signal volume across four executive indicators." action={<span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1 text-[8px] font-bold text-[var(--text-secondary)]">1M · Daily</span>} />
          <button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-1 text-[9px] font-extrabold text-[var(--accent)] hover:underline">Explore <ArrowUpRight className="h-3 w-3" /></button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {TREND_SERIES.map((series) => {
            const selected = visibleSeries.includes(series.key);
            return (
              <button
                key={series.key}
                type="button"
                onClick={() => toggleSeries(series.key)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[8px] font-bold transition ${selected ? "border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--text-primary)]" : "border-transparent bg-transparent text-[var(--text-muted)] opacity-60"}`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: series.color, opacity: selected ? 1 : .35 }} />
                {series.label}
                <span className="tabular-nums text-[var(--text-muted)]">{totals[series.key]}</span>
              </button>
            );
          })}
        </div>

        {hasData && active.length > 0 ? (
          <svg viewBox="0 0 820 260" role="img" aria-label="Rolling 30-day daily intelligence chart with selectable lines for total signals, competitor moves, opportunities and risks" className="mt-1 h-[190px] w-full overflow-visible sm:h-[210px]">
            <defs>
              {TREND_SERIES.map((series) => (
                <linearGradient key={series.key} id={`rm-line-fill-${series.key}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={series.color} stopOpacity=".20" />
                  <stop offset="100%" stopColor={series.color} stopOpacity="0" />
                </linearGradient>
              ))}
            </defs>
            {[0, 1, 2, 3, 4].map((tick) => {
              const y = yBottom - (tick / 4) * chartHeight;
              const value = Math.round((tick / 4) * yMax);
              return (
                <g key={tick}>
                  <line x1={xStart} x2={xEnd} y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 6" />
                  <text x="36" y={y + 3} textAnchor="end" fill="var(--text-muted)" fontSize="9">{value}</text>
                </g>
              );
            })}
            {active.map((series) => {
              const points = pointsBySeries[series.key] || [];
              return (
                <g key={series.key}>
                  <path d={smoothLine(points)} fill="none" stroke={series.color} strokeWidth={series.key === "signals" ? 3.2 : 2.5} strokeLinecap="round" strokeLinejoin="round" opacity=".96" />
                  {points.filter((_, index) => index % 5 === 0 || index === 29).map((point, index) => (
                    <circle key={index} cx={point.x} cy={point.y} r="3.2" fill="var(--surface)" stroke={series.color} strokeWidth="2">
                      <title>{series.label}: {point.value} on {point.date}</title>
                    </circle>
                  ))}
                </g>
              );
            })}
            {[0, 7, 14, 21, 29].map((index) => (
              <text key={index} x={xStart + (index * (xEnd - xStart)) / 29} y="244" textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontWeight="600">{buckets[index].label}</text>
            ))}
          </svg>
        ) : (
          <div className="mt-3 flex h-[190px] items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] text-center">
            <div><Activity className="mx-auto h-6 w-6 text-[var(--text-muted)]" /><p className="mt-2 text-[11px] font-bold text-[var(--text-primary)]">{hasData ? "Select at least one indicator" : "No signals in the last 30 days"}</p><p className="mt-1 text-[9px] text-[var(--text-secondary)]">The chart follows the current search and facet filters.</p></div>
          </div>
        )}

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
          <span className="text-[8px] font-semibold text-[var(--text-muted)]">{chartIntelligence.length.toLocaleString()} matching records · last 30 days · current facets</span>
          <span className="text-[8px] font-semibold text-[var(--text-muted)]">Source dates: {dateBasis === "detected" ? "ingestion" : "published/event"}</span>
        </div>
      </div>
    </section>
  );
}

function SignalMixChart({ themeCounts, total, onSelectSignal }: {
  themeCounts: CountEntry[];
  total: number;
  onSelectSignal: (type: string) => void;
}) {
  const slices = useMemo(() => {
    const top = themeCounts.slice(0, 5);
    const remainder = themeCounts.slice(5).reduce((sum, [, count]) => sum + count, 0);
    return [...top, ...(remainder ? [["Other", remainder] as CountEntry] : [])];
  }, [themeCounts]);

  const radius = 53;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <section className="relative overflow-hidden rounded-[19px] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--card-shadow)] sm:p-4">
      <div className="pointer-events-none absolute -bottom-20 -right-16 h-48 w-48 rounded-full bg-[var(--info-soft)] opacity-70 blur-3xl" />
      <div className="relative">
        <PanelHeader eyebrow="Signal composition" title="Where attention is moving" detail="Share of intelligence by detected category." action={<PieChart className="h-5 w-5 text-[var(--accent)]" />} />
        <div className="mt-3 flex flex-col items-center gap-2">
          <div className="relative h-[112px] w-[112px] shrink-0">
            <svg viewBox="0 0 140 140" role="img" aria-label="Signal category distribution donut chart" className="h-full w-full -rotate-90">
              <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--surface-subtle)" strokeWidth="15" />
              {slices.map(([name, count], index) => {
                const length = total > 0 ? (count / total) * circumference : 0;
                const currentOffset = offset;
                offset += length;
                return (
                  <circle
                    key={name}
                    cx="70" cy="70" r={radius}
                    fill="none"
                    stroke={CHART_COLORS[index % CHART_COLORS.length]}
                    strokeWidth="15"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.max(0, length - 2)} ${circumference}`}
                    strokeDashoffset={-currentOffset}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-[23px] font-black leading-none tracking-tight text-[var(--text-primary)]">{total.toLocaleString()}</span>
              <span className="mt-1 text-[8px] font-black uppercase tracking-[0.16em] text-[var(--text-muted)]">Signals</span>
            </div>
          </div>
          <div className="w-full min-w-0 space-y-1.5">
            {slices.length ? slices.map(([name, count], index) => {
              const percentage = total ? Math.round((count / total) * 100) : 0;
              return (
                <button key={name} type="button" onClick={() => name !== "Other" && onSelectSignal(name)} disabled={name === "Other"} className="group flex w-full items-center gap-2 text-left disabled:cursor-default">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                  <span className="min-w-0 flex-1 truncate text-[9px] font-bold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">{name}</span>
                  <span className="text-[9px] font-black tabular-nums text-[var(--text-primary)]">{percentage}%</span>
                  <span className="w-7 text-right text-[9px] font-semibold tabular-nums text-[var(--text-muted)]">{count}</span>
                </button>
              );
            }) : <p className="text-[10px] text-[var(--text-secondary)]">No categories available.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

function CompetitivePulse({ competitorRows, onSelectCompetitor }: {
  competitorRows: CompetitorEntry[];
  onSelectCompetitor: (name: string) => void;
}) {
  const max = Math.max(1, ...competitorRows.map((row) => row.signalCount));
  return (
    <section className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--card-shadow)] sm:p-6">
      <PanelHeader eyebrow="Competitive pulse" title="Competitor activity" detail="Tracked competitors ranked by matching signals." action={<BarChart3 className="h-5 w-5 text-[var(--accent)]" />} />
      <div className="mt-3 space-y-2.5">
        {competitorRows.length ? competitorRows.map((competitor, index) => (
          <button key={competitor.slug} type="button" onClick={() => onSelectCompetitor(competitor.name)} className="group w-full text-left">
            <span className="mb-1 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[8px] font-black text-white" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}>{index + 1}</span>
                <span className="truncate text-[9px] font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent)]">{competitor.name}{competitor.isPrimary ? " · Primary" : ""}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5"><span className="text-[10px] font-black tabular-nums text-[var(--text-primary)]">{competitor.signalCount}</span>{competitor.growthLabel && <span className={`rounded-full px-1.5 py-0.5 text-[7px] font-black ${competitor.growthPositive === false ? "bg-[var(--negative-soft)] text-[var(--negative)]" : "bg-[var(--positive-soft)] text-[var(--positive)]"}`}>{competitor.growthLabel}</span>}</span>
            </span>
            <span className="block h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, (competitor.signalCount / max) * 100)}%`, background: CHART_COLORS[index % CHART_COLORS.length] }} />
            </span>
          </button>
        )) : <p className="py-8 text-center text-[10px] text-[var(--text-secondary)]">No tracked competitor activity in this view.</p>}
      </div>
    </section>
  );
}

function GeographicPulse({ geographyCounts, onSelectGeography }: {
  geographyCounts: CountEntry[];
  onSelectGeography: (geography: string) => void;
}) {
  const max = Math.max(1, ...geographyCounts.map(([, count]) => count));
  return (
    <section className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--card-shadow)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe2 className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-[9px] font-black uppercase tracking-[0.15em] text-[var(--text-primary)]">Market footprint</span>
        </div>
        <span className="text-[8px] font-medium text-[var(--text-muted)]">Signal records by reported geography</span>
      </div>
      {geographyCounts.length ? (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {geographyCounts.slice(0, 5).map(([name, count], index) => (
            <button key={name} type="button" onClick={() => onSelectGeography(name)} className="group flex min-w-0 items-center gap-2 rounded-xl bg-[var(--surface-muted)] px-2.5 py-2 text-left transition hover:bg-[var(--accent-soft)]">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
              <span className="min-w-0 flex-1 truncate text-[9px] font-bold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">{name}</span>
              <span className="text-[10px] font-black tabular-nums text-[var(--text-primary)]">{count}</span>
              <span className="h-1 w-9 shrink-0 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <span className="block h-full rounded-full" style={{ width: `${Math.max(3, (count / max) * 100)}%`, background: CHART_COLORS[index % CHART_COLORS.length] }} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[9px] text-[var(--text-muted)]">Geography will appear when source records include a location.</p>
      )}
    </section>
  );
}

export default function CommandCentreVisuals(props: Props) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <SignalActivityChart intelligence={props.intelligence} chartIntelligence={props.chartIntelligence} dateBasis={props.dateBasis} onOpenExplorer={props.onOpenExplorer} />
        </div>
        <div className="min-w-0 lg:col-span-3">
          <SignalMixChart themeCounts={props.themeCounts} total={props.intelligence.length} onSelectSignal={props.onSelectSignal} />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <CompetitivePulse competitorRows={props.competitorRows} onSelectCompetitor={props.onSelectCompetitor} />
        </div>
      </div>
      <GeographicPulse geographyCounts={props.geographyCounts} onSelectGeography={props.onSelectGeography} />
    </div>
  );
}
