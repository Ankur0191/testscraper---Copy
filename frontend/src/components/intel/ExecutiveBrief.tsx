"use client";

import { useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Building2, CalendarClock, ChartNoAxesCombined,
  ChevronRight, ExternalLink, Layers3, Radar, X,
} from "lucide-react";
import type { IntelligenceSignal } from "@/lib/types";
import { normalizeSignalType, normalizeThemeName, parseSignalDate } from "@/lib/intelligence/normalization";
import Link from "next/link";

type ExecutiveBriefProps = {
  intelligence: IntelligenceSignal[];
  lastUpdatedAt?: string | null;
  refreshError?: string | null;
  onSelectSignal?: (type: string) => void;
  onSelectCompetitor?: (name: string, signalType?: string) => void;
};

const PALETTE: Record<string, { color: string; soft: string; label: string }> = {
  "M&A": { color: "#8B5CF6", soft: "#F3E8FF", label: "M&A" },
  "Financial": { color: "#0891B2", soft: "#CFFAFE", label: "Financial" },
  "Leadership": { color: "#0D9488", soft: "#CCFBF1", label: "Leadership" },
  "Pricing": { color: "#E11D48", soft: "#FFE4E6", label: "Pricing" },
  "Product": { color: "#7C3AED", soft: "#EDE9FE", label: "Product" },
  "Hiring": { color: "#059669", soft: "#D1FAE5", label: "Hiring" },
  "Expansion": { color: "#4F46E5", soft: "#E0E7FF", label: "Expansion" },
  "Sustainability": { color: "#65A30D", soft: "#ECFCCB", label: "Sustainability" },
  "Regulation": { color: "#D97706", soft: "#FEF3C7", label: "Regulation" },
  "Regulatory": { color: "#D97706", soft: "#FEF3C7", label: "Regulatory" },
  "Contract": { color: "#0284C7", soft: "#E0F2FE", label: "Contract" },
  "Partnership": { color: "#C026D3", soft: "#FAE8FF", label: "Partnership" },
  "Technology": { color: "#2563EB", soft: "#DBEAFE", label: "Technology" },
  "Other": { color: "#64748B", soft: "#F1F5F9", label: "Other" },
};

function themeOf(signal: IntelligenceSignal) {
  return normalizeSignalType(signal.type, signal.category, signal.pillar) || "Other";
}

function colorOf(theme: string) {
  return PALETTE[theme] ?? PALETTE.Other;
}

function formatDate(value: string | undefined) {
  const parsed = parseSignalDate(value);
  if (!parsed) return "Date unavailable";
  return parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function relativeDate(value: string | undefined) {
  const parsed = parseSignalDate(value);
  if (!parsed) return "Undated";
  const days = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 86_400_000));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

type Point = { x: number; y: number; count: number; label: string };

function SignalTrendChart({
  signals,
  lastUpdatedAt,
  refreshError,
}: {
  signals: IntelligenceSignal[];
  lastUpdatedAt?: string | null;
  refreshError?: string | null;
}) {
  const updatedLabel = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : null;
  const valid = useMemo(() => signals
    .map((signal) => ({ signal, date: parseSignalDate(signal.date) }))
    .filter((item): item is { signal: IntelligenceSignal; date: Date } => Boolean(item.date))
    .sort((a, b) => a.date.getTime() - b.date.getTime()), [signals]);

  const points = useMemo(() => {
    if (valid.length === 0) return [] as Point[];
    const first = valid[0].date.getTime();
    const last = valid[valid.length - 1].date.getTime();
    const span = Math.max(86_400_000, last - first);
    const bucketCount = Math.min(12, Math.max(6, Math.ceil(span / (7 * 86_400_000))));
    const buckets = Array.from({ length: bucketCount }, (_, index) => ({
      index,
      count: 0,
      date: new Date(first + (span * index) / Math.max(1, bucketCount - 1)),
    }));
    valid.forEach(({ date }) => {
      const index = Math.min(bucketCount - 1, Math.floor(((date.getTime() - first) / span) * (bucketCount - 1)));
      buckets[index].count += 1;
    });
    const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
    return buckets.map((bucket, index) => ({
      x: 22 + (index / Math.max(1, bucketCount - 1)) * 456,
      y: 116 - (bucket.count / max) * 84,
      count: bucket.count,
      label: bucket.date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
    }));
  }, [valid]);

  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const area = points.length ? `${path} L ${points[points.length - 1].x} 128 L ${points[0].x} 128 Z` : "";

  const peak = points.reduce<Point | null>((best, point) => !best || point.count > best.count ? point : best, null);
  const latest = valid.length ? valid[valid.length - 1].date : null;
  const latestCount = latest ? valid.filter((item) => item.date.toDateString() === latest.toDateString()).length : 0;

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.035)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ChartNoAxesCombined className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-extrabold tracking-tight text-slate-900">Signal activity</h3>
            <span className="rounded-md border border-emerald-100 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-700">Trend</span>
          </div>
          <p className="mt-1.5 pl-10 text-[11px] font-medium text-slate-500">
            Observed intelligence volume across the selected view
            <span className="mx-1.5 text-slate-300">·</span>
            {refreshError ? (
              <span className="font-semibold text-amber-700" title={refreshError}>Refresh delayed</span>
            ) : updatedLabel ? (
              <span className="font-semibold text-emerald-700" title="Signal data refreshes automatically every minute and when you return to this tab">
                Auto-updated {updatedLabel}
              </span>
            ) : (
              <span className="text-slate-400">Loading live data…</span>
            )}
          </p>
        </div>
        <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] font-bold text-slate-500">{signals.length.toLocaleString()} matching records</span>
      </div>

      <div className="grid grid-cols-1 gap-3 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_170px]">
        <div className="min-w-0">
          <div className="mb-1 flex items-end justify-between gap-4 px-1">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400">Selected signal set</p>
              <p className="mt-1 text-2xl font-black leading-none tracking-tight tabular-nums text-slate-900">{signals.length.toLocaleString()}</p>
            </div>
            <div className="mb-0.5 inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Activity plotted from dated records
            </div>
          </div>

          <svg viewBox="0 0 500 155" role="img" aria-label="Signal activity trend chart" className="block h-[160px] w-full overflow-visible sm:h-[190px]">
            <defs>
              <linearGradient id="intelTrendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.005" />
              </linearGradient>
              <linearGradient id="intelTrendLine" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0D9488" />
                <stop offset="100%" stopColor="#22C55E" />
              </linearGradient>
            </defs>
            {[32, 58, 84, 110, 128].map((y) => <line key={y} x1="20" y1={y} x2="482" y2={y} stroke="#E9EEF3" strokeDasharray={y === 128 ? "0" : "3 5"} strokeWidth="1" />)}
            {points.length > 1 && <path d={area} fill="url(#intelTrendFill)" />}
            {points.length > 1 && <path d={path} fill="none" stroke="url(#intelTrendLine)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
            {points.map((point, index) => (
              <g key={`${point.label}-${index}`}>
                <circle cx={point.x} cy={point.y} r="6" fill="#10B981" opacity="0.10" />
                <circle cx={point.x} cy={point.y} r="3.1" fill="#FFFFFF" stroke="#059669" strokeWidth="2" />
                <title>{`${point.label}: ${point.count} signals`}</title>
              </g>
            ))}
            {points.filter((_, index) => index === 0 || index === points.length - 1 || index === Math.floor(points.length / 2)).map((point, index) => (
              <text key={`${point.label}-axis-${index}`} x={point.x} y="148" textAnchor={index === 0 ? "start" : index === 2 ? "end" : "middle"} fill="#94A3B8" fontSize="9" fontWeight="600">{point.label}</text>
            ))}
            {points.length === 0 && <text x="250" y="76" textAnchor="middle" fill="#94A3B8" fontSize="12">No dated signals in this view</text>}
          </svg>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-1 xl:content-start">
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
            <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-slate-400"><Activity className="h-3 w-3 text-emerald-600" /> Peak bucket</div>
            <p className="mt-2 text-xl font-black leading-none tabular-nums text-slate-900">{peak?.count ?? 0}</p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">{peak?.label ?? "No date data"}</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
            <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-slate-400"><Building2 className="h-3 w-3 text-violet-600" /> Active firms</div>
            <p className="mt-2 text-xl font-black leading-none tabular-nums text-slate-900">{new Set(signals.map((signal) => signal.company.name)).size}</p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">With matching signals</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 sm:col-span-1 xl:col-span-1">
            <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-slate-400"><CalendarClock className="h-3 w-3 text-sky-600" /> Most recent</div>
            <p className="mt-2 text-[15px] font-black leading-none text-slate-900">{latest ? latest.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "—"}</p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">{latestCount} signal{latestCount === 1 ? "" : "s"} on latest date</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <span className="block h-8 w-16" />;
  const max = Math.max(1, ...values);
  const d = values.map((value, index) => {
    const x = 2 + (index / (values.length - 1)) * 70;
    const y = 27 - (value / max) * 23;
    return `${index === 0 ? "M" : "L"} ${x} ${y}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 74 31" aria-hidden="true" className="h-8 w-[74px] shrink-0 overflow-visible">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DetailDrawer({ signal, onClose, onSelectSignal, onSelectCompetitor }: {
  signal: IntelligenceSignal;
  onClose: () => void;
  onSelectSignal?: (type: string) => void;
  onSelectCompetitor?: (name: string, signalType?: string) => void;
}) {
  const color = colorOf(themeOf(signal));
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="intel-development-title" className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6" style={{ background: `linear-gradient(125deg, ${color.soft} 0%, #FFFFFF 66%)` }}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md px-2 py-1 text-[10px] font-black uppercase tracking-[0.12em]" style={{ background: color.soft, color: color.color }}>{themeOf(signal)}</span>
              <span className="text-[10px] font-bold text-slate-500">{formatDate(signal.date)}</span>
              {signal.geography && <span className="rounded-md bg-white/80 px-2 py-1 text-[10px] font-bold text-slate-500">{signal.geography}</span>}
            </div>
            <h3 id="intel-development-title" className="mt-3 text-lg font-extrabold leading-snug tracking-tight text-slate-900 sm:text-xl">{signal.title}</h3>
            <p className="mt-1.5 text-xs font-bold text-slate-500">{signal.company.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close development details" className="rounded-lg border border-slate-200 bg-white/80 p-2 text-slate-400 transition hover:text-slate-800"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-4 px-5 py-5 sm:px-6">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">What happened</p>
            <p className="mt-1.5 text-sm leading-6 text-slate-700">{signal.summary || "No summary was provided for this signal."}</p>
          </div>
          {signal.whyItMatters && <div className="rounded-xl border border-violet-100 bg-violet-50/70 p-4"><p className="text-[10px] font-black uppercase tracking-[0.14em] text-violet-700">Why it matters</p><p className="mt-1.5 text-sm leading-6 text-slate-700">{signal.whyItMatters}</p></div>}
          {signal.source?.name && <p className="text-[11px] font-semibold text-slate-500">Source: {signal.source.name}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
          <button type="button" onClick={() => { onSelectSignal?.(themeOf(signal)); onClose(); }} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-extrabold text-white transition hover:bg-slate-700">Explore this theme <ArrowUpRight className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => { onSelectCompetitor?.(signal.company.name, themeOf(signal)); onClose(); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100">Filter this company</button>
          {signal.source?.url && <a href={signal.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100">Open source <ExternalLink className="h-3.5 w-3.5" /></a>}
          <Link href={`/competitors/${signal.company.slug}`} className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-extrabold text-violet-700 hover:bg-violet-50">Full profile <ChevronRight className="h-3.5 w-3.5" /></Link>
        </div>
      </section>
    </div>
  );
}

export default function ExecutiveBrief({ intelligence, lastUpdatedAt, refreshError, onSelectSignal, onSelectCompetitor }: ExecutiveBriefProps) {
  const [selectedDevelopment, setSelectedDevelopment] = useState<IntelligenceSignal | null>(null);

  const sortedByDate = useMemo(() => [...intelligence].sort((a, b) => {
    const aDate = parseSignalDate(a.date)?.getTime() ?? 0;
    const bDate = parseSignalDate(b.date)?.getTime() ?? 0;
    return bDate - aDate;
  }), [intelligence]);

  const themeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    intelligence.forEach((signal) => {
      const theme = themeOf(signal);
      counts.set(theme, (counts.get(theme) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [intelligence]);

  const companies = useMemo(() => {
    const counts = new Map<string, number>();
    intelligence.forEach((signal) => counts.set(signal.company.name, (counts.get(signal.company.name) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [intelligence]);

  const metrics = useMemo(() => {
    const calc = (theme: string) => intelligence.filter((signal) => themeOf(signal) === theme).length;
    return [
      { label: "All signals", value: intelligence.length, theme: "Other", onClick: () => onSelectSignal?.("All Signals") },
      { label: "Regulatory", value: calc("Regulation") + calc("Regulatory"), theme: "Regulatory", onClick: () => onSelectSignal?.("Regulation") },
      { label: "Financial", value: calc("Financial"), theme: "Financial", onClick: () => onSelectSignal?.("Financial") },
      { label: "M&A", value: calc("M&A"), theme: "M&A", onClick: () => onSelectSignal?.("M&A") },
      { label: "Leadership", value: calc("Leadership"), theme: "Leadership", onClick: () => onSelectSignal?.("Leadership") },
      { label: "Product", value: calc("Product"), theme: "Product", onClick: () => onSelectSignal?.("Product") },
      { label: "Sustainability", value: calc("Sustainability"), theme: "Sustainability", onClick: () => onSelectSignal?.("Sustainability") },
    ];
  }, [intelligence, onSelectSignal]);

  const peakCompany = companies[0];
  const trend = useMemo(() => {
    const dated = intelligence
      .map((signal) => parseSignalDate(signal.date))
      .filter((date): date is Date => Boolean(date))
      .sort((a, b) => a.getTime() - b.getTime());
    if (dated.length === 0) return [] as number[];

    const first = dated[0].getTime();
    const last = dated[dated.length - 1].getTime();
    const span = Math.max(86_400_000, last - first);
    const bucketCount = 8;
    const buckets = Array.from({ length: bucketCount }, () => 0);
    dated.forEach((date) => {
      const index = Math.min(bucketCount - 1, Math.floor(((date.getTime() - first) / span) * (bucketCount - 1)));
      buckets[index] += 1;
    });
    return buckets;
  }, [intelligence]);

  if (intelligence.length === 0) {
    return <div className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500">No intelligence matches the current view. Widen the date range or clear a filter to continue.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {metrics.map((metric) => {
          const color = colorOf(metric.theme);
          return (
            <button key={metric.label} type="button" onClick={metric.onClick} className="group relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.035)] transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300">
              <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color.color }} />
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[9px] font-black uppercase tracking-[0.12em] text-slate-400">{metric.label}</span>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color.color }} />
              </div>
              <div className="mt-2 flex items-end justify-between gap-1">
                <span className="text-[25px] font-black leading-none tracking-tight tabular-nums text-slate-900">{metric.value.toLocaleString()}</span>
                <MiniSparkline values={trend} color={color.color} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold text-slate-500">View signals</span>
                <ArrowUpRight className="h-3 w-3 text-slate-300 transition group-hover:text-slate-700" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
        <SignalTrendChart signals={intelligence} lastUpdatedAt={lastUpdatedAt} refreshError={refreshError} />

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.035)]">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700"><Layers3 className="h-4 w-4" /></span>
                <h3 className="text-sm font-extrabold tracking-tight text-slate-900">Signal mix</h3>
              </div>
              <p className="mt-1.5 pl-10 text-[11px] font-medium text-slate-500">Composition of the active intelligence set</p>
            </div>
            <span className="rounded-lg bg-violet-50 px-2.5 py-1.5 text-[10px] font-black text-violet-700">{themeCounts.length} themes</span>
          </div>
          <div className="space-y-3 px-5 py-4">
            {themeCounts.slice(0, 6).map(([theme, count]) => {
              const color = colorOf(theme);
              const share = Math.round((count / Math.max(1, intelligence.length)) * 100);
              return (
                <button key={theme} type="button" onClick={() => onSelectSignal?.(theme)} className="group block w-full rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color.color }} />
                      <span className="truncate text-[11px] font-bold text-slate-700 group-hover:text-slate-950">{theme}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-black tabular-nums text-slate-900">{count} <span className="ml-1 text-[9px] font-bold text-slate-400">{share}%</span></span>
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${share}%`, backgroundColor: color.color }} />
                  </span>
                </button>
              );
            })}
            {themeCounts.length > 6 && <button type="button" onClick={() => onSelectSignal?.("All Signals")} className="mt-1 flex w-full items-center justify-between rounded-lg border border-dashed border-slate-200 px-3 py-2 text-[10px] font-extrabold text-violet-700 transition hover:border-violet-200 hover:bg-violet-50">Explore all themes <ChevronRight className="h-3.5 w-3.5" /></button>}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.035)]">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><Radar className="h-4 w-4" /></span>
              <div><h3 className="text-sm font-extrabold text-slate-900">Executive signals</h3><p className="mt-0.5 text-[10px] font-medium text-slate-500">Most active themes and the companies involved</p></div>
            </div>
            <span className="text-[10px] font-bold text-slate-400">{Math.min(themeCounts.length, 5)} shown</span>
          </div>
          <div className="divide-y divide-slate-100">
            {themeCounts.slice(0, 5).map(([theme, count], index) => {
              const color = colorOf(theme);
              const themeCompanies = [...new Set(intelligence.filter((signal) => themeOf(signal) === theme).map((signal) => signal.company.name))];
              const percent = Math.max(5, (count / Math.max(1, themeCounts[0]?.[1] ?? 1)) * 100);
              return (
                <button key={theme} type="button" onClick={() => onSelectSignal?.(theme)} className="group grid w-full grid-cols-[28px_minmax(0,1fr)_62px] items-center gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 sm:px-5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-black" style={{ backgroundColor: color.soft, color: color.color }}>{String(index + 1).padStart(2, "0")}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-extrabold text-slate-800 group-hover:text-slate-950">{theme}</span>
                      <span className="text-[9px] font-bold text-slate-400">{themeCompanies.length} companies</span>
                    </span>
                    <span className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <span className="block rounded-full transition-all duration-500" style={{ width: `${percent}%`, backgroundColor: color.color }} />
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-lg font-black leading-none tabular-nums text-slate-900">{count}</span>
                    <span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">Signals</span>
                  </span>
                </button>
              );
            })}
          </div>
          {peakCompany && <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3"><Building2 className="h-3.5 w-3.5 text-slate-400" /><span className="text-[10px] font-semibold text-slate-500">Most active:</span><button type="button" onClick={() => onSelectCompetitor?.(peakCompany[0])} className="text-[10px] font-extrabold text-violet-700 hover:underline">{peakCompany[0]}</button><span className="rounded-md bg-white px-2 py-1 text-[9px] font-black text-slate-600 ring-1 ring-slate-200">{peakCompany[1]} signals</span></div>}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.035)]">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-700"><Activity className="h-4 w-4" /></span>
              <div><h3 className="text-sm font-extrabold text-slate-900">Key developments</h3><p className="mt-0.5 text-[10px] font-medium text-slate-500">Recent changes worth a closer look</p></div>
            </div>
            <span className="rounded-lg bg-slate-50 px-2 py-1.5 text-[10px] font-black text-slate-500">{Math.min(4, sortedByDate.length)} latest</span>
          </div>
          <div className="divide-y divide-slate-100">
            {sortedByDate.slice(0, 4).map((signal) => {
              const color = colorOf(themeOf(signal));
              return (
                <button key={signal.id} type="button" onClick={() => setSelectedDevelopment(signal)} className="group flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 sm:px-5">
                  <span className="mt-0.5 h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: color.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider" style={{ backgroundColor: color.soft, color: color.color }}>{themeOf(signal)}</span>
                      <span className="text-[9px] font-bold text-slate-400">{relativeDate(signal.date)}</span>
                    </span>
                    <span className="mt-1.5 block text-[12px] font-extrabold leading-snug text-slate-800 group-hover:text-slate-950">{signal.title}</span>
                    <span className="mt-1 block text-[10px] font-semibold text-slate-500">{signal.company.name}{signal.geography ? ` · ${signal.geography}` : ""}</span>
                  </span>
                  <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-slate-600" />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {selectedDevelopment && <DetailDrawer signal={selectedDevelopment} onClose={() => setSelectedDevelopment(null)} onSelectSignal={onSelectSignal} onSelectCompetitor={onSelectCompetitor} />}
    </div>
  );
}
