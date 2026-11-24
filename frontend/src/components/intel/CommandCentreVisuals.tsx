"use client";

import { useMemo } from "react";
import { Activity, ArrowUpRight, BarChart3, Globe2, PieChart } from "lucide-react";
import type { IntelligenceSignal } from "@/lib/types";
import { parseSignalDate } from "@/lib/intelligence/normalization";

type CountEntry = [string, number];
type CompetitorEntry = { slug: string; name: string; signalCount: number; isPrimary?: boolean; growthLabel?: string | null; growthPositive?: boolean | null };

type Props = {
  intelligence: IntelligenceSignal[];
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

function SignalActivityChart({ intelligence, onOpenExplorer }: { intelligence: IntelligenceSignal[]; onOpenExplorer: () => void }) {
  const buckets = useMemo(() => {
    const dated = intelligence
      .map((signal) => parseSignalDate(signal.source?.publishedAt) ?? parseSignalDate(signal.date))
      .filter((date): date is Date => Boolean(date))
      .map((date) => date.getTime())
      .sort((a, b) => a - b);

    if (!dated.length) return [];

    const day = 24 * 60 * 60 * 1000;
    const latest = dated[dated.length - 1];
    const span = Math.max(7 * day, latest - dated[0] + 1);
    const start = latest - span;
    const bucketSize = span / 8;
    const counts = Array.from({ length: 8 }, () => 0);

    dated.forEach((timestamp) => {
      const index = Math.min(7, Math.max(0, Math.floor((timestamp - start) / bucketSize)));
      counts[index] += 1;
    });

    return counts.map((count, index) => {
      const timestamp = start + bucketSize * (index + 0.5);
      return {
        count,
        label: new Date(timestamp).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
      };
    });
  }, [intelligence]);

  const maximum = Math.max(1, ...buckets.map((bucket) => bucket.count));
  const chartPoints = buckets.map((bucket, index) => ({
    x: 34 + (index * 552) / Math.max(1, buckets.length - 1),
    y: 170 - (bucket.count / maximum) * 128,
  }));
  const linePath = chartPoints.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const areaPath = buckets.length
    ? `${linePath} L ${chartPoints[chartPoints.length - 1].x} 184 L ${chartPoints[0].x} 184 Z`
    : "";

  return (
    <section className="relative overflow-hidden rounded-[19px] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--card-shadow)] sm:p-4">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[var(--accent-soft)] opacity-55 blur-3xl" />
      <div className="relative">
        <PanelHeader
          eyebrow="Signal velocity"
          title="Intelligence activity"
          detail="Records grouped by their source-published or event date."
          action={<span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-[9px] font-bold text-[var(--text-secondary)]"><Activity className="h-3 w-3 text-[var(--accent)]" /> {buckets.length ? "Live dataset" : "No dated records"}</span>}
        />
        <div className="mt-3">
          {buckets.length ? (
            <svg viewBox="0 0 620 220" role="img" aria-label="Signal activity trend chart" className="h-[158px] w-full overflow-visible sm:h-[170px]">
              <defs>
                <linearGradient id="rm-activity-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity=".30" />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity=".015" />
                </linearGradient>
                <linearGradient id="rm-activity-line" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0%" stopColor="var(--chart-2)" />
                  <stop offset="55%" stopColor="var(--chart-1)" />
                  <stop offset="100%" stopColor="var(--chart-3)" />
                </linearGradient>
              </defs>
              {[44, 88, 132, 176].map((y) => (
                <line key={y} x1="28" x2="600" y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 6" />
              ))}
              <path d={areaPath} fill="url(#rm-activity-fill)" />
              <path d={linePath} fill="none" stroke="url(#rm-activity-line)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              {chartPoints.map((point, index) => (
                <g key={index}>
                  <circle cx={point.x} cy={point.y} r="7" fill="var(--surface)" stroke={index % 2 ? "var(--chart-1)" : "var(--chart-2)"} strokeWidth="3" />
                  <circle cx={point.x} cy={point.y} r="2.5" fill="var(--chart-1)" />
                </g>
              ))}
              {buckets.map((bucket, index) => (
                <text key={index} x={chartPoints[index].x} y="207" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">{bucket.label}</text>
              ))}
              <text x="30" y="18" fill="var(--text-muted)" fontSize="9" fontWeight="700">{maximum.toLocaleString()} max per interval</text>
            </svg>
          ) : (
            <div className="flex h-[158px] items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] text-center">
              <div><Activity className="mx-auto h-6 w-6 text-[var(--text-muted)]" /><p className="mt-2 text-[11px] font-bold text-[var(--text-primary)]">No dated signals to plot</p><p className="mt-1 text-[9px] text-[var(--text-secondary)]">The chart will appear when date fields are available.</p></div>
            </div>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
          <span className="text-[9px] font-semibold text-[var(--text-muted)]">{intelligence.length.toLocaleString()} matching records · current filters</span>
          <button type="button" onClick={onOpenExplorer} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[var(--accent)] hover:underline">Open signal explorer <ArrowUpRight className="h-3 w-3" /></button>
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
    <section className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--card-shadow)] sm:p-6">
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
          <SignalActivityChart intelligence={props.intelligence} onOpenExplorer={props.onOpenExplorer} />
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
