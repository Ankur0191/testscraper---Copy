"use client";

import { useParams } from "next/navigation";
import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, ReferenceLine, LabelList,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  PieChart, Pie, Sector, Legend,
} from "recharts";
import {
  ArrowLeft, ExternalLink, TrendingUp, TrendingDown,
  Users, DollarSign, BarChart3, Zap, CheckCircle2,
  AlertCircle, Activity, ChevronRight, PieChart as PieIcon,
  BarChart2, Maximize2, X, Download, Bookmark, BookmarkCheck,
  Trophy, Lightbulb, Info,
} from "lucide-react";
import type { CompetitorFinancials } from "@/data/mockFinancials";
import { loadFinancialUniverse } from "@/lib/financial-currency/financialData";
import { useOrgContext } from "@/lib/context/OrgContext";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useFinancialCurrency } from "@/lib/financial-currency/FinancialCurrencyContext";

// ─── Palette ──────────────────────────────────────────────────────────────────
const BRAND  = "#A05AFF";
const TEAL   = "#4BCBEB";
const GREEN  = "#1BCFB4";
const AMBER  = "#F5A623";
const RED    = "#FF6B6B";
const INDIGO = "#6366F1";

const PEER_COLORS = [
  "#A05AFF","#4BCBEB","#1BCFB4","#F5A623",
  "#FF6B6B","#6366F1","#34D399","#F87171",
  "#60A5FA","#FBBF24","#A78BFA",
];

// ─── localStorage helpers ─────────────────────────────────────────────────────
function getStorageKey(slug: string, chartKey: string) {
  return `fin-chart-type:${slug}:${chartKey}`;
}
function loadDefault(slug: string, chartKey: string): "bar" | "pie" {
  if (typeof window === "undefined") return "bar";
  const v = localStorage.getItem(getStorageKey(slug, chartKey));
  return (v === "pie" ? "pie" : "bar");
}
function saveDefault(slug: string, chartKey: string, type: "bar" | "pie") {
  if (typeof window === "undefined") return;
  localStorage.setItem(getStorageKey(slug, chartKey), type);
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label, suffix = "", currencyValue = suffix === "M" }: any) {
  const { currency } = useFinancialCurrency();
  const symbol = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 })
    .formatToParts(0).find((part) => part.type === "currency")?.value ?? currency + " ";
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#1a1a2e] text-white rounded-2xl shadow-2xl px-5 py-3.5 text-[13px] border border-white/10 backdrop-blur-sm min-w-[160px]">
      <p className="font-extrabold text-white/80 mb-2 text-[11px] uppercase tracking-widest">{label}</p>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: p.color ?? "#fff" }}>
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: p.color ?? "#fff" }} />
            {p.name}
          </span>
          <span className="font-extrabold text-white">
            {typeof p.value === "number"
              ? p.value >= 1000
                ? `${currencyValue ? symbol : ""}${(p.value / 1000).toFixed(1)}B`
                : `${currencyValue ? symbol : ""}${p.value.toLocaleString("en-US", { maximumFractionDigits: 1 })}${suffix}`
              : "—"}
          </span>
        </div>
      ))}
    </div>
  );
}
function PctTooltip(props: any) { return <ChartTooltip {...props} suffix="%" />; }
function RevTooltip(props: any) { return <ChartTooltip {...props} suffix="M" currencyValue />; }
function CountTooltip(props: any) { return <ChartTooltip {...props} suffix="" currencyValue={false} />; }

// ─── Pie label ────────────────────────────────────────────────────────────────
const RADIAN = Math.PI / 180;
function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent, name, value, isCurrent }: any) {
  if (percent < 0.05) return null;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill={isCurrent ? "#fff" : "#374151"} textAnchor="middle" dominantBaseline="central"
      style={{ fontSize: 10, fontWeight: 800, fontFamily: "inherit" }}>
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
}

// ─── Rank badge ───────────────────────────────────────────────────────────────
function RankBadge({ rank, total, ascending = false }: { rank: number; total: number; ascending?: boolean }) {
  const isTop = ascending ? rank === total : rank === 1;
  const color = isTop ? GREEN : rank <= Math.ceil(total / 3) ? BRAND : rank <= Math.ceil((2 * total) / 3) ? AMBER : RED;
  return (
    <div
      className="flex items-center gap-1.5 text-[11px] font-extrabold px-3 py-1 rounded-full border animate-fadein"
      style={{ color, background: `${color}12`, borderColor: `${color}30` }}
    >
      <Trophy className="w-3 h-3" />
      #{rank} of {total}
    </div>
  );
}

// ─── Insight callout ──────────────────────────────────────────────────────────
function InsightCallout({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 mt-4 px-4 py-3 rounded-xl border border-[#A05AFF]/20 bg-[#A05AFF]/5">
      <Lightbulb className="w-4 h-4 mt-0.5 shrink-0" style={{ color: BRAND }} />
      <p className="text-[12px] font-semibold text-gray-700 leading-relaxed">{text}</p>
    </div>
  );
}

// ─── Chart type toggle ────────────────────────────────────────────────────────
function ChartTypeToggle({
  chartKey, slug, value, onChange,
}: {
  chartKey: string; slug: string; value: "bar" | "pie"; onChange: (v: "bar" | "pie") => void;
}) {
  const [savedDefault, setSavedDefault] = useState<"bar" | "pie">(() => loadDefault(slug, chartKey));
  const isDefault = savedDefault === value;

  function handleSetDefault() {
    saveDefault(slug, chartKey, value);
    setSavedDefault(value);
  }

  return (
    <div className="flex items-center gap-2">
      {/* Bar / Pie toggle pill */}
      <div className="relative flex items-center bg-gray-100 rounded-xl p-1 gap-0.5">
        <div
          className="absolute top-1 bottom-1 rounded-lg transition-all duration-200 shadow-sm"
          style={{
            background: "white",
            width: "calc(50% - 2px)",
            left: value === "bar" ? "4px" : "calc(50% + 2px)",
          }}
        />
        <button
          onClick={() => onChange("bar")}
          className={cn(
            "relative z-10 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors duration-150",
            value === "bar" ? "text-gray-900" : "text-gray-400 hover:text-gray-600"
          )}
          title="Bar chart"
        >
          <BarChart2 className="w-3.5 h-3.5" /> Bar
        </button>
        <button
          onClick={() => onChange("pie")}
          className={cn(
            "relative z-10 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors duration-150",
            value === "pie" ? "text-gray-900" : "text-gray-400 hover:text-gray-600"
          )}
          title="Pie chart"
        >
          <PieIcon className="w-3.5 h-3.5" /> Pie
        </button>
      </div>

      {/* Set as default */}
      <button
        onClick={handleSetDefault}
        title={isDefault ? "This is your default view" : "Set as default view"}
        className={cn(
          "flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg border transition-all duration-150",
          isDefault
            ? "text-emerald-600 bg-emerald-50 border-emerald-200"
            : "text-gray-400 bg-gray-50 border-gray-200 hover:text-[#A05AFF] hover:border-[#A05AFF]/30"
        )}
      >
        {isDefault ? <BookmarkCheck className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
        {isDefault ? "Default" : "Set default"}
      </button>
    </div>
  );
}

// ─── Fullscreen modal ─────────────────────────────────────────────────────────
function FullscreenModal({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8"
      style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(6px)" }}>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden
        animate-modal-in border border-gray-200">
        <div className="flex items-start justify-between px-8 py-5 border-b border-gray-100">
          <div>
            <h3 className="text-[18px] font-extrabold text-gray-900">{title}</h3>
            {subtitle && <p className="text-[12px] text-gray-400 font-medium mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors">
            <X className="w-4 h-4 text-gray-600" />
          </button>
        </div>
        <div className="flex-1 overflow-auto px-8 py-6">{children}</div>
      </div>
    </div>
  );
}

// ─── Peer flyout ──────────────────────────────────────────────────────────────
function PeerFlyout({ peer, onClose }: { peer: CompetitorFinancials | null; onClose: () => void }) {
  const { formatMetric } = useFinancialCurrency();
  if (!peer) return null;
  const margin =
    peer.adjustedOperatingMargin ?? peer.adjustedEbitdaMargin ?? peer.ebitdaMargin ?? peer.ebitMargin ?? null;

  return (
    <div className="absolute z-40 top-2 right-2 bg-[#1a1a2e] text-white rounded-2xl shadow-2xl p-4 min-w-[220px]
      border border-white/10 backdrop-blur-xl animate-fadein"
      onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-[13px] font-extrabold text-white">{peer.name}</p>
        <button onClick={onClose} className="text-white/40 hover:text-white">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="space-y-1.5 text-[11px]">
        {[
          { l: "Revenue", v: formatMetric(peer.revenue) },
          { l: "Margin", v: margin != null ? `${margin.toFixed(1)}%` : "—" },
          { l: "Growth", v: peer.revenueGrowth != null ? `${peer.revenueGrowth > 0 ? "+" : ""}${peer.revenueGrowth.toFixed(1)}%` : "—" },
          { l: "Employees", v: peer.employees?.toLocaleString() ?? "—" },
        ].map(r => (
          <div key={r.l} className="flex justify-between">
            <span className="text-white/50 font-semibold">{r.l}</span>
            <span className="text-white font-extrabold">{r.v}</span>
          </div>
        ))}
      </div>
      <a href={peer.source.url} target="_blank" rel="noreferrer"
        className="flex items-center gap-1 text-[10px] font-bold text-[#A05AFF] hover:underline mt-3">
        <ExternalLink className="w-3 h-3" /> View source
      </a>
    </div>
  );
}

// ─── Chart card wrapper ───────────────────────────────────────────────────────
function ChartCard({
  title, subtitle, children, accent = BRAND,
  chartKey, slug, chartType, onChartTypeChange, rank, rankTotal,
  insight, showTypeToggle = true,
}: {
  title: string; subtitle?: string; children: React.ReactNode; accent?: string;
  chartKey: string; slug: string; chartType: "bar" | "pie";
  onChartTypeChange: (key: string, type: "bar" | "pie") => void;
  rank?: number; rankTotal?: number;
  insight?: string;
  showTypeToggle?: boolean;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  // Scroll-in animation
  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold: 0.1 }
    );
    if (cardRef.current) obs.observe(cardRef.current);
    return () => obs.disconnect();
  }, []);

  // Export to PNG
  const handleExport = useCallback(async () => {
    if (!cardRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(cardRef.current, { quality: 0.95, backgroundColor: "#fff" });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/\s+/g, "-").toLowerCase()}.png`;
      a.click();
    } catch {
      console.warn("Export failed");
    }
  }, [title]);

  const content = (
    <>
      <div className="px-6 pt-6 pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="w-1 h-8 rounded-full shrink-0 mt-0.5"
              style={{ background: `linear-gradient(180deg, ${accent}, ${TEAL})` }} />
            <div className="min-w-0">
              <h3 className="text-[16px] font-extrabold text-gray-900 tracking-tight truncate">{title}</h3>
              {subtitle && <p className="text-[11px] font-medium text-gray-400 mt-0.5 leading-relaxed">{subtitle}</p>}
            </div>
          </div>

          {/* Right toolbar */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {rank != null && rankTotal != null && (
              <RankBadge rank={rank} total={rankTotal} />
            )}
            {showTypeToggle && (
              <ChartTypeToggle
                chartKey={chartKey}
                slug={slug}
                value={chartType}
                onChange={(v) => onChartTypeChange(chartKey, v)}
              />
            )}
            <button
              onClick={handleExport}
              title="Export as PNG"
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-gray-100 hover:bg-[#A05AFF] hover:text-white text-gray-500 transition-all"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setFullscreen(true)}
              title="Expand fullscreen"
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-gray-100 hover:bg-[#A05AFF] hover:text-white text-gray-500 transition-all"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 pb-6 pt-2">
        {children}
        {insight && <InsightCallout text={insight} />}
      </div>
    </>
  );

  return (
    <>
      <div
        ref={cardRef}
        className={cn(
          "bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden relative transition-all duration-700",
          visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        )}
      >
        {content}
      </div>

      {fullscreen && (
        <FullscreenModal title={title} subtitle={subtitle} onClose={() => setFullscreen(false)}>
          <div style={{ height: "60vh" }}>{children}</div>
          {insight && <InsightCallout text={insight} />}
        </FullscreenModal>
      )}
    </>
  );
}

// ─── KPI metric card ─────────────────────────────────────────────────────────
function KpiCard({
  label, value, sub, accent, icon: Icon, trend,
}: {
  label: string; value: string; sub?: string;
  accent?: string; icon?: any; trend?: "up" | "down" | null;
}) {
  return (
    <div
      className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 hover:shadow-md transition-all group"
      style={{ borderTop: `3px solid ${accent || BRAND}` }}
    >
      {Icon && (
        <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: `${accent || BRAND}15` }}>
          <Icon className="w-5 h-5" style={{ color: accent || BRAND }} strokeWidth={2.2} />
        </div>
      )}
      <p className="text-[28px] font-extrabold text-gray-900 tracking-tight leading-none">{value}</p>
      <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-2">{label}</p>
      {sub && (
        <p className="text-[12px] text-gray-500 mt-1 flex items-center gap-1 font-medium">
          {trend === "up" && <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />}
          {trend === "down" && <TrendingDown className="w-3.5 h-3.5 text-red-500" />}
          {sub}
        </p>
      )}
    </div>
  );
}

// ─── Highlight banner ─────────────────────────────────────────────────────────
function Highlight({ text, index }: { text: string; index: number }) {
  const palette = [
    { dot: BRAND,  bg: `${BRAND}08`,  border: `${BRAND}25`  },
    { dot: TEAL,   bg: `${TEAL}08`,   border: `${TEAL}25`   },
    { dot: GREEN,  bg: `${GREEN}08`,  border: `${GREEN}25`  },
    { dot: AMBER,  bg: `${AMBER}08`,  border: `${AMBER}25`  },
  ];
  const c = palette[index % palette.length];
  return (
    <div className="flex items-start gap-3.5 rounded-2xl px-5 py-4 border" style={{ background: c.bg, borderColor: c.border }}>
      <div className="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style={{ background: c.dot }} />
      <p className="text-[14px] font-semibold text-gray-700 leading-relaxed">{text}</p>
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-[20px] font-extrabold text-gray-900 tracking-tight">{title}</h2>
      {sub && <p className="text-[13px] text-gray-500 font-medium mt-0.5">{sub}</p>}
    </div>
  );
}

// ─── Axis helpers ─────────────────────────────────────────────────────────────
const axisStyle = { fontSize: 11, fontWeight: 700, fill: "#9ca3af", fontFamily: "inherit" };

// ─── Main page ────────────────────────────────────────────────────────────────
export default function CompetitorFinancialPage() {
  const { convertAmount, formatMetric: displayMetric, formatMillions: displayMillions } = useFinancialCurrency();
  const { organizationId } = useOrgContext();
  const params = useParams();
  const slug = params?.slug as string;
  const [financialUniverse, setFinancialUniverse] = useState<CompetitorFinancials[]>([]);
  const [financialLoading, setFinancialLoading] = useState(true);
  const [financialError, setFinancialError] = useState<string | null>(null);
  const comp = financialUniverse.find((company) => company.slug === slug);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!SUPABASE_CONFIGURED || !organizationId) {
        setFinancialError("Supabase workspace context is unavailable. Financial disclosures could not be loaded.");
        setFinancialLoading(false);
        return;
      }
      try {
        const rows = await loadFinancialUniverse(createClient(), organizationId);
        if (cancelled) return;
        setFinancialUniverse(rows);
        setFinancialError(null);
      } catch (error) {
        if (cancelled) return;
        setFinancialError(error instanceof Error ? error.message : "Could not load financial disclosures from Supabase.");
      } finally {
        if (!cancelled) setFinancialLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [organizationId]);

  // ── Chart type state (initialized from localStorage) ─────────────────────
  const CHART_KEYS = ["revenue", "margin", "growth", "fcf", "workforce"] as const;
  type ChartKey = typeof CHART_KEYS[number];

  const [chartTypes, setChartTypes] = useState<Record<ChartKey, "bar" | "pie">>(() => ({
    revenue:   "bar",
    margin:    "bar",
    growth:    "bar",
    fcf:       "bar",
    workforce: "bar",
  }));

  // Load from localStorage after mount
  useEffect(() => {
    setChartTypes({
      revenue:   loadDefault(slug, "revenue"),
      margin:    loadDefault(slug, "margin"),
      growth:    loadDefault(slug, "growth"),
      fcf:       loadDefault(slug, "fcf"),
      workforce: loadDefault(slug, "workforce"),
    });
  }, [slug]);

  function handleChartTypeChange(key: string, type: "bar" | "pie") {
    setChartTypes(prev => ({ ...prev, [key]: type }));
  }

  // ── Peer flyout state ─────────────────────────────────────────────────────
  const [flyoutPeer, setFlyoutPeer] = useState<CompetitorFinancials | null>(null);

  // ── Peer datasets ─────────────────────────────────────────────────────────
  const getMargin = (f: CompetitorFinancials) =>
    f.adjustedOperatingMargin ?? f.adjustedEbitdaMargin ?? f.ebitdaMargin ?? f.ebitMargin ?? null;

  const revenueData = useMemo(() =>
    financialUniverse
      .filter(f => f.revenue?.value != null)
      .map((f, i) => ({
        name: f.name.replace("TÜV ", "TÜV\u00A0").replace("UL Solutions", "UL Sol.").replace("Bureau Veritas", "BV"),
        fullName: f.name,
        value: convertAmount(f.revenue!.value!, f.revenue!.currency) ?? f.revenue!.value!,
        currency: f.revenue!.currency,
        isCurrent: f.slug === slug,
        slug: f.slug,
        color: PEER_COLORS[i % PEER_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value),
  [slug, convertAmount]);

  const marginData = useMemo(() =>
    financialUniverse
      .map((f, i) => ({
        name: f.name.replace("TÜV ", "TÜV\u00A0").replace("UL Solutions", "UL Sol.").replace("Bureau Veritas", "BV"),
        fullName: f.name,
        value: getMargin(f),
        isCurrent: f.slug === slug,
        slug: f.slug,
        color: PEER_COLORS[i % PEER_COLORS.length],
      }))
      .filter(d => d.value != null)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0)),
  [slug]);

  const growthData = useMemo(() =>
    financialUniverse
      .map(f => ({
        name: f.name.replace("TÜV ", "TÜV\u00A0").replace("UL Solutions", "UL Sol.").replace("Bureau Veritas", "BV"),
        fullName: f.name,
        reported: f.revenueGrowth,
        organic: f.organicGrowth,
        isCurrent: f.slug === slug,
        slug: f.slug,
      }))
      .filter(d => d.reported != null || d.organic != null)
      .sort((a, b) => (b.reported ?? b.organic ?? 0) - (a.reported ?? a.organic ?? 0)),
  [slug]);

  const fcfData = useMemo(() =>
    financialUniverse
      .filter(f => (f.freeCashFlow ?? f.adjustedFreeCashFlow)?.value != null)
      .map((f, i) => {
        const fcf = f.freeCashFlow ?? f.adjustedFreeCashFlow;
        return {
          name: f.name.replace("TÜV ", "TÜV\u00A0").replace("UL Solutions", "UL Sol.").replace("Bureau Veritas", "BV"),
          fullName: f.name,
          value: convertAmount(fcf!.value!, fcf!.currency) ?? fcf!.value!,
          isCurrent: f.slug === slug,
          slug: f.slug,
          color: PEER_COLORS[i % PEER_COLORS.length],
        };
      })
      .sort((a, b) => b.value - a.value),
  [slug, convertAmount]);

  const employeeData = useMemo(() =>
    financialUniverse
      .filter(f => f.employees != null)
      .map((f, i) => ({
        name: f.name.replace("TÜV ", "TÜV\u00A0").replace("UL Solutions", "UL Sol.").replace("Bureau Veritas", "BV"),
        fullName: f.name,
        value: f.employees!,
        isCurrent: f.slug === slug,
        slug: f.slug,
        color: PEER_COLORS[i % PEER_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value),
  [slug]);

  // ── Radar data ────────────────────────────────────────────────────────────
  const radarData = useMemo(() => {
    if (!comp) return [];
    const rev = comp.revenue?.value == null ? 0 : (convertAmount(comp.revenue.value, comp.revenue.currency) ?? comp.revenue.value);
    const maxRev = Math.max(...financialUniverse.map(f => {
      if (f.revenue?.value == null) return 0;
      return convertAmount(f.revenue.value, f.revenue.currency) ?? f.revenue.value;
    }));
    const marg  = getMargin(comp) ?? 0;
    const maxMarg = Math.max(...financialUniverse.map(f => getMargin(f) ?? 0));
    const grw   = comp.revenueGrowth ?? comp.organicGrowth ?? 0;
    const maxGrw = Math.max(...financialUniverse.map(f => f.revenueGrowth ?? f.organicGrowth ?? 0));
    const fcfMetric = comp.freeCashFlow ?? comp.adjustedFreeCashFlow;
    const fcf = fcfMetric?.value == null ? 0 : (convertAmount(fcfMetric.value, fcfMetric.currency) ?? fcfMetric.value);
    const maxFcf = Math.max(...financialUniverse.map(f => {
      const metric = f.freeCashFlow ?? f.adjustedFreeCashFlow;
      if (metric?.value == null) return 0;
      return convertAmount(metric.value, metric.currency) ?? metric.value;
    }));
    const emp   = comp.employees ?? 0;
    const maxEmp = Math.max(...financialUniverse.map(f => f.employees ?? 0));
    return [
      { metric: "Revenue Scale",   score: maxRev  ? Math.round((rev  / maxRev)  * 100) : 0 },
      { metric: "Margin Quality",  score: maxMarg ? Math.round((marg / maxMarg) * 100) : 0 },
      { metric: "Revenue Growth",  score: maxGrw  ? Math.round((grw  / maxGrw)  * 100) : 0 },
      { metric: "Cash Generation", score: maxFcf  ? Math.round((fcf  / maxFcf)  * 100) : 0 },
      { metric: "Workforce Scale", score: maxEmp  ? Math.round((emp  / maxEmp)  * 100) : 0 },
    ];
  }, [comp, slug, convertAmount]);

  // ── Waterfall ─────────────────────────────────────────────────────────────
  const profitWaterfall = useMemo(() => {
    if (!comp) return [];
    const convertMetric = (metric: { value: number | null; currency?: string } | null | undefined) =>
      metric?.value == null ? null : (convertAmount(metric.value, metric.currency) ?? metric.value);
    const rows = [
      { name: "Revenue", value: convertMetric(comp.revenue), fill: BRAND },
      { name: "Adj. Op. Profit", value: convertMetric(comp.adjustedOperatingProfit), fill: TEAL },
      { name: "EBIT / Op. Profit", value: convertMetric(comp.operatingProfit ?? comp.ebit), fill: GREEN },
      { name: "EBITDA", value: convertMetric(comp.ebitda ?? comp.adjustedEbitda), fill: AMBER },
      { name: "Net Profit", value: convertMetric(comp.netProfitAttributable ?? comp.netProfit), fill: INDIGO },
      { name: "Free Cash Flow", value: convertMetric(comp.freeCashFlow ?? comp.adjustedFreeCashFlow), fill: "#10B981" },
      { name: "Op. Cash Flow", value: convertMetric(comp.operatingCashFlow), fill: "#3B82F6" },
    ].filter((r) => r.value != null);
    return rows as { name: string; value: number; fill: string }[];
  }, [comp, convertAmount]);

  // ── Rank computations ─────────────────────────────────────────────────────
  const revRank = useMemo(() => {
    const idx = revenueData.findIndex(d => d.isCurrent);
    return idx >= 0 ? idx + 1 : null;
  }, [revenueData]);

  const marginRank = useMemo(() => {
    const idx = marginData.findIndex(d => d.isCurrent);
    return idx >= 0 ? idx + 1 : null;
  }, [marginData]);

  const fcfRank = useMemo(() => {
    const idx = fcfData.findIndex(d => d.isCurrent);
    return idx >= 0 ? idx + 1 : null;
  }, [fcfData]);

  const workforceRank = useMemo(() => {
    const idx = employeeData.findIndex(d => d.isCurrent);
    return idx >= 0 ? idx + 1 : null;
  }, [employeeData]);

  // ── Smart insights ────────────────────────────────────────────────────────
  const insights = useMemo(() => {
    if (!comp) return {} as Record<string, string>;
    const name = comp.name;

    // Revenue insight
    let revenueInsight = "";
    if (revRank != null) {
      if (revRank === 1) {
        revenueInsight = `${name} leads the TIC competitive set by revenue, generating more than any tracked peer in the selected reporting universe.`;
      } else {
        const leader = revenueData[0];
        const ratio = leader.value > 0 && comp.revenue?.value
          ? (leader.value / comp.revenue.value).toFixed(1) : null;
        revenueInsight = `${name} ranks #${revRank} of ${revenueData.length} by revenue. The market leader is ${leader.fullName}${ratio ? `, generating ${ratio}× more revenue` : ""}.`;
      }
    }

    // Margin insight
    let marginInsight = "";
    if (marginRank != null) {
      const compMargin = getMargin(comp) ?? 0;
      if (marginRank === 1) {
        marginInsight = `${name} has the highest margin in the peer set at ${compMargin.toFixed(1)}%, signalling exceptional operational efficiency.`;
      } else {
        const leader = marginData[0];
        const gap = ((leader.value ?? 0) - compMargin).toFixed(1);
        marginInsight = `${name} ranks #${marginRank} of ${marginData.length} by margin. Closing the ${gap}pp gap to leader ${leader.fullName} would represent a significant efficiency opportunity.`;
      }
    }

    // FCF insight
    let fcfInsight = "";
    if (fcfRank != null) {
      if (fcfRank === 1) {
        fcfInsight = `${name} generates the most free cash flow in the competitive set, reflecting strong capital conversion capabilities.`;
      } else {
        const leader = fcfData[0];
        const compFcf = (comp.freeCashFlow ?? comp.adjustedFreeCashFlow)?.value ?? 0;
        const ratio = compFcf > 0 ? (leader.value / compFcf).toFixed(1) : null;
        fcfInsight = `${name} ranks #${fcfRank} of ${fcfData.length} for free cash flow. The leader ${leader.fullName} generates${ratio ? ` ${ratio}× more FCF` : " more FCF"}, suggesting stronger cash conversion.`;
      }
    }

    // Growth insight
    let growthInsight = "";
    const compGrowth = comp.revenueGrowth ?? comp.organicGrowth;
    if (compGrowth != null) {
      const sortedGrowth = [...growthData].sort((a, b) => (b.reported ?? b.organic ?? 0) - (a.reported ?? a.organic ?? 0));
      const gRank = sortedGrowth.findIndex(d => d.isCurrent) + 1;
      if (gRank === 1) {
        growthInsight = `${name} is the fastest-growing company in the TIC peer set at ${compGrowth > 0 ? "+" : ""}${compGrowth.toFixed(1)}% reported growth.`;
      } else if (gRank > 0) {
        growthInsight = `${name} ranks #${gRank} of ${growthData.length} for revenue growth at ${compGrowth > 0 ? "+" : ""}${compGrowth.toFixed(1)}%. The fastest-growing peer is ${sortedGrowth[0].fullName}.`;
      }
    }

    return { revenue: revenueInsight, margin: marginInsight, fcf: fcfInsight, growth: growthInsight };
  }, [comp, slug, revRank, marginRank, fcfRank, revenueData, marginData, fcfData, growthData]);

  // ── Peer click handler ────────────────────────────────────────────────────
  function handleBarClick(data: any) {
    if (!data?.activePayload?.[0]) return;
    const entry = data.activePayload[0].payload;
    if (entry.isCurrent || !entry.slug) return;
    const peer = financialUniverse.find(f => f.slug === entry.slug);
    if (peer) setFlyoutPeer(peer);
  }

  // Wait for the Supabase-backed financial universe before declaring a route missing.
  if (financialLoading) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[#F8F9FC] px-6 py-24">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm" role="status" aria-live="polite">
          <Activity className="h-5 w-5 animate-spin text-violet-600" />
          <div>
            <p className="text-[13px] font-extrabold text-slate-900">Loading financial profile</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Reading company disclosures from Supabase…</p>
          </div>
        </div>
      </div>
    );
  }

  if (financialError) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center bg-[#F8F9FC] px-6 py-24 text-center">
        <AlertCircle className="h-7 w-7 text-amber-600" />
        <h1 className="mt-3 text-[18px] font-extrabold text-slate-900">Financial data could not be loaded</h1>
        <p className="mt-1 max-w-lg text-[12px] text-slate-500">{financialError}</p>
        <Link href="/financials" className="mt-5 rounded-xl bg-violet-600 px-4 py-2.5 text-[12px] font-bold text-white">Back to Financials</Link>
      </div>
    );
  }

  // Not found
  if (!comp) {
    return (
      <div className="flex flex-col items-center justify-center min-h-full py-32 bg-[#F8F9FC]">
        <h1 className="text-2xl font-extrabold text-gray-900 mb-2">Company not found</h1>
        <p className="text-gray-500 mb-6">This competitor is not part of the current TIC workspace.</p>
        <Link href="/financials" className="px-5 py-2.5 bg-[#A05AFF] text-white text-[13px] font-bold rounded-xl hover:bg-[#A05AFF]/90 transition-colors">
          ← Back to Financials
        </Link>
      </div>
    );
  }

  const margin = getMargin(comp);
  const marginLabel =
    comp.adjustedOperatingMargin != null ? "Adj. Op. Margin" :
    comp.adjustedEbitdaMargin    != null ? "Adj. EBITDA Margin" :
    comp.ebitdaMargin            != null ? "EBITDA Margin" :
    comp.ebitMargin              != null ? "EBIT Margin" : "Margin";

  // ── Shared chart props ────────────────────────────────────────────────────
  const sharedCardProps = {
    slug,
    onChartTypeChange: handleChartTypeChange,
  };

  return (
    <>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes modalIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
        .animate-fadein { animation: fadeIn 0.28s ease forwards; }
        .animate-modal-in { animation: modalIn 0.2s ease forwards; }
        .financial-scroll { scroll-margin-top: 112px; }
      `}</style>

      {/* Financial workspace only. The global AppShell, top bar, sidebar and notification control are untouched. */}
      <div className="min-h-full bg-[#F5F7FB]">
        {/* Company identity and executive summary */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-[1600px] px-5 py-6 sm:px-7 xl:px-10 xl:py-7">
            <div className="mb-5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-400">
              <Link href="/financials" className="inline-flex items-center gap-1.5 transition hover:text-violet-700">
                <ArrowLeft className="h-3.5 w-3.5" />
                Financial Intelligence
              </Link>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <span className="font-bold text-slate-700">{comp.name}</span>
            </div>

            <div className="flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2.5">
                  <h1 className="text-[30px] font-black leading-tight tracking-[-0.04em] text-slate-950 sm:text-[36px]">
                    {comp.name}
                  </h1>
                  {comp.source.verified ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified source
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-700">
                      <AlertCircle className="h-3.5 w-3.5" /> Estimated data
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
                  <span className="font-semibold">{comp.period}</span>
                  <span className="text-slate-300">/</span>
                  <span>{comp.source.type}</span>
                  <span className="text-slate-300">/</span>
                  <span>Company financial profile</span>
                </div>
                {comp.source.note && (
                  <div className="mt-4 flex max-w-3xl items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/80 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{comp.source.note}</span>
                  </div>
                )}
              </div>

              <a
                href={comp.source.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] font-bold text-slate-600 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open official source
              </a>
            </div>

            {/* Executive KPI row: one place for the headline numbers */}
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Revenue</span>
                  <BarChart3 className="h-4 w-4 text-violet-500" />
                </div>
                <p className="mt-2 text-[22px] font-black tracking-tight text-slate-950">{displayMetric(comp.revenue)}</p>
                <p className="mt-1 text-[10px] font-semibold text-slate-400">{comp.period} reported</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Revenue growth</span>
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                </div>
                <p className={cn("mt-2 text-[22px] font-black tracking-tight", (comp.revenueGrowth ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600")}>
                  {comp.revenueGrowth == null ? "—" : (comp.revenueGrowth > 0 ? "+" : "") + comp.revenueGrowth.toFixed(1) + "%"}
                </p>
                <p className="mt-1 text-[10px] font-semibold text-slate-400">Reported YoY</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Organic growth</span>
                  <Activity className="h-4 w-4 text-cyan-500" />
                </div>
                <p className="mt-2 text-[22px] font-black tracking-tight text-slate-950">
                  {comp.organicGrowth == null ? "—" : (comp.organicGrowth > 0 ? "+" : "") + comp.organicGrowth.toFixed(1) + "%"}
                </p>
                <p className="mt-1 text-[10px] font-semibold text-slate-400">Underlying growth</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">{marginLabel}</span>
                  <TrendingUp className="h-4 w-4 text-blue-500" />
                </div>
                <p className="mt-2 text-[22px] font-black tracking-tight text-slate-950">{margin == null ? "—" : margin.toFixed(1) + "%"}</p>
                <p className="mt-1 text-[10px] font-semibold text-slate-400">Best available margin</p>
              </div>

              <div className="col-span-2 rounded-xl border border-slate-200 bg-white px-4 py-3.5 sm:col-span-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Employees</span>
                  <Users className="h-4 w-4 text-indigo-500" />
                </div>
                <p className="mt-2 text-[22px] font-black tracking-tight text-slate-950">{comp.employees?.toLocaleString() ?? "—"}</p>
                <p className="mt-1 text-[10px] font-semibold text-slate-400">Reported headcount</p>
              </div>
            </div>

            {/* In-page navigation; global application navigation remains unchanged */}
            <nav aria-label="Financial profile sections" className="mt-6 flex gap-1 overflow-x-auto border-t border-slate-100 pt-3">
              {[
                { href: "#overview", label: "Overview" },
                { href: "#peers", label: "Peer performance" },
                { href: "#momentum", label: "Growth & cash" },
                { href: "#financials", label: "Financial statements" },
                { href: "#signals", label: "Insights & sources" },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="shrink-0 rounded-lg px-3 py-2 text-[10px] font-extrabold text-slate-500 transition hover:bg-violet-50 hover:text-violet-700"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        </section>

        <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-6 sm:px-7 xl:px-10 xl:py-8">
          {/* Overview: financial shape plus the most decision-useful signals */}
          <section id="overview" className="financial-scroll grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
            <div className="min-w-0">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-violet-600">At a glance</p>
                  <h2 className="mt-1 text-[18px] font-black tracking-tight text-slate-950">Income & cash profile</h2>
                  <p className="mt-1 text-[11px] text-slate-500">Disclosed financial amounts for {comp.name}</p>
                </div>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[9px] font-bold text-slate-500">{comp.period}</span>
              </div>

              {profitWaterfall.length > 1 ? (
                <ChartCard
                  title="Reported financial metrics"
                  subtitle="Revenue, profit and cash-flow figures as disclosed in the source report"
                  accent={BRAND}
                  chartKey="profit-profile"
                  chartType="bar"
                  showTypeToggle={false}
                  slug={slug}
                  onChartTypeChange={handleChartTypeChange}
                >
                  <div className="h-[250px] w-full sm:h-[285px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={profitWaterfall} margin={{ top: 18, right: 10, left: 0, bottom: 36 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                        <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 9 }} angle={-18} textAnchor="end" interval={0} height={48} axisLine={false} tickLine={false} />
                        <YAxis tick={{ ...axisStyle, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => v >= 1000 ? (v / 1000).toFixed(1) + "B" : v + "M"} />
                        <Tooltip content={<RevTooltip />} cursor={{ fill: "#f8fafc" }} />
                        <Bar dataKey="value" name="Reported amount" radius={[5, 5, 0, 0]}>
                          {profitWaterfall.map((entry, index) => <Cell key={index} fill={entry.fill} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              ) : (
                <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center text-[12px] text-slate-400">
                  Not enough comparable financial metrics are disclosed to build this view.
                </div>
              )}
            </div>

            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-700">Executive readout</p>
                  <h2 className="mt-1 text-[18px] font-black tracking-tight text-slate-950">What stands out</h2>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
                  <Lightbulb className="h-4 w-4" />
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  { label: "Revenue position", value: insights.revenue, color: "bg-violet-500" },
                  { label: "Growth signal", value: insights.growth, color: "bg-emerald-500" },
                  { label: "Margin position", value: insights.margin, color: "bg-cyan-500" },
                  { label: "Cash generation", value: insights.fcf, color: "bg-amber-500" },
                ].filter((item) => Boolean(item.value)).map((item) => (
                  <div key={item.label} className="flex gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
                    <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", item.color)} />
                    <div className="min-w-0">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-slate-400">{item.label}</p>
                      <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-700">{item.value}</p>
                    </div>
                  </div>
                ))}
                {!insights.revenue && !insights.growth && !insights.margin && !insights.fcf && (
                  <p className="rounded-xl bg-slate-50 p-4 text-[11px] leading-relaxed text-slate-500">
                    More verified financial disclosures are needed to generate peer-based observations for this company.
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-[10px]">
                <span className="font-semibold text-slate-400">Peer universe</span>
                <span className="font-extrabold text-slate-800">{financialUniverse.length} companies</span>
              </div>
            </aside>
          </section>

          {/* Peer comparison: the central analytical workspace */}
          <section id="peers" className="financial-scroll space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-violet-600">Competitive position</p>
                <h2 className="mt-1 text-[20px] font-black tracking-tight text-slate-950">How the company compares</h2>
                <p className="mt-1 text-[11px] text-slate-500">The selected company is highlighted. Select a peer bar for a quick company snapshot.</p>
              </div>
              <div className="flex items-center gap-3 text-[9px] font-bold text-slate-500">
                <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-violet-500" /> {comp.name}</span>
                <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> Other peers</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="relative min-w-0" onClick={() => setFlyoutPeer(null)}>
                <ChartCard
                  title="Revenue scale"
                  subtitle="Reported revenue across the TIC peer set"
                  accent={BRAND}
                  chartKey="revenue"
                  chartType={chartTypes.revenue}
                  rank={revRank ?? undefined}
                  rankTotal={revenueData.length}
                  insight={insights.revenue}
                  {...sharedCardProps}
                >
                  {chartTypes.revenue === "bar" ? (
                    <div className="relative h-[260px] w-full sm:h-[285px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={revenueData} margin={{ top: 18, right: 8, left: 0, bottom: 48 }} onClick={handleBarClick}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                          <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 9 }} angle={-24} textAnchor="end" interval={0} height={46} axisLine={false} tickLine={false} />
                          <YAxis tick={{ ...axisStyle, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => v >= 1000 ? (v / 1000).toFixed(0) + "B" : v + "M"} />
                          <Tooltip content={<RevTooltip />} cursor={{ fill: "#f8fafc" }} />
                          <Bar dataKey="value" name="Revenue" radius={[5, 5, 0, 0]} style={{ cursor: "pointer" }}>
                            {revenueData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? BRAND : "#cbd5e1"} opacity={entry.isCurrent ? 1 : 0.72} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                      {flyoutPeer && <PeerFlyout peer={flyoutPeer} onClose={() => setFlyoutPeer(null)} />}
                    </div>
                  ) : (
                    <div className="h-[260px] w-full sm:h-[285px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={revenueData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={104} labelLine={false} label={PieLabel}>
                            {revenueData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? BRAND : PEER_COLORS[index % PEER_COLORS.length]} opacity={entry.isCurrent ? 1 : 0.72} />)}
                          </Pie>
                          <Tooltip content={<RevTooltip />} />
                          <Legend iconSize={8} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartCard>
              </div>

              {marginData.length > 1 && (
                <div className="relative min-w-0" onClick={() => setFlyoutPeer(null)}>
                  <ChartCard
                    title="Operating margin"
                    subtitle="Best available margin metric per company · 15% reference line"
                    accent={TEAL}
                    chartKey="margin"
                    chartType={chartTypes.margin}
                    rank={marginRank ?? undefined}
                    rankTotal={marginData.length}
                    insight={insights.margin}
                    {...sharedCardProps}
                  >
                    {chartTypes.margin === "bar" ? (
                      <div className="h-[260px] w-full sm:h-[285px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={marginData} margin={{ top: 18, right: 10, left: 0, bottom: 48 }} onClick={handleBarClick}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                            <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 9 }} angle={-24} textAnchor="end" interval={0} height={46} axisLine={false} tickLine={false} />
                            <YAxis tick={{ ...axisStyle, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => v + "%"} domain={[0, 30]} />
                            <Tooltip content={<PctTooltip />} cursor={{ fill: "#f8fafc" }} />
                            <ReferenceLine y={15} stroke={TEAL} strokeDasharray="5 4" strokeWidth={1.5} />
                            <Bar dataKey="value" name="Margin" radius={[5, 5, 0, 0]} style={{ cursor: "pointer" }}>
                              {marginData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? TEAL : "#cbd5e1"} opacity={entry.isCurrent ? 1 : 0.72} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-[260px] w-full sm:h-[285px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={marginData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={104} labelLine={false} label={PieLabel}>
                              {marginData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? BRAND : PEER_COLORS[index % PEER_COLORS.length]} opacity={entry.isCurrent ? 1 : 0.72} />)}
                            </Pie>
                            <Tooltip content={<PctTooltip />} />
                            <Legend iconSize={8} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </ChartCard>
                </div>
              )}
            </div>
          </section>

          {/* Growth and cash generation */}
          <section id="momentum" className="financial-scroll space-y-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-600">Business momentum</p>
              <h2 className="mt-1 text-[20px] font-black tracking-tight text-slate-950">Growth & cash generation</h2>
              <p className="mt-1 text-[11px] text-slate-500">Separate underlying growth from reported growth, then assess cash conversion.</p>
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {growthData.length > 1 && (
                <ChartCard
                  title="Reported vs organic growth"
                  subtitle="Growth rates across the competitive set"
                  accent={GREEN}
                  chartKey="growth"
                  chartType={chartTypes.growth}
                  insight={insights.growth}
                  {...sharedCardProps}
                >
                  {chartTypes.growth === "bar" ? (
                    <>
                      <div className="mb-2 flex flex-wrap items-center gap-4 px-2 text-[9px] font-bold text-slate-500">
                        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-violet-500" /> Reported</span>
                        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-cyan-500" /> Organic</span>
                      </div>
                      <div className="h-[250px] w-full sm:h-[275px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={growthData} margin={{ top: 14, right: 8, left: 0, bottom: 48 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                            <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 9 }} angle={-24} textAnchor="end" interval={0} height={46} axisLine={false} tickLine={false} />
                            <YAxis tick={{ ...axisStyle, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => v + "%"} />
                            <Tooltip content={<PctTooltip />} cursor={{ fill: "#f8fafc" }} />
                            <ReferenceLine y={0} stroke="#cbd5e1" />
                            <Bar dataKey="reported" name="Reported growth" fill={BRAND} fillOpacity={0.88} radius={[4, 4, 0, 0]} />
                            <Bar dataKey="organic" name="Organic growth" fill={TEAL} fillOpacity={0.9} radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </>
                  ) : (
                    <div className="h-[250px] w-full sm:h-[275px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={growthData.filter((item) => item.reported != null).map((item) => ({ ...item, value: Math.max(item.reported ?? 0, 0) }))} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={102} label={PieLabel} labelLine={false}>
                            {growthData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? BRAND : PEER_COLORS[index % PEER_COLORS.length]} />)}
                          </Pie>
                          <Tooltip content={<PctTooltip />} />
                          <Legend iconSize={8} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartCard>
              )}

              {fcfData.length > 1 && (
                <div className="relative min-w-0" onClick={() => setFlyoutPeer(null)}>
                  <ChartCard
                    title="Free cash flow"
                    subtitle="Reported or adjusted FCF across peers"
                    accent={GREEN}
                    chartKey="fcf"
                    chartType={chartTypes.fcf}
                    rank={fcfRank ?? undefined}
                    rankTotal={fcfData.length}
                    insight={insights.fcf}
                    {...sharedCardProps}
                  >
                    {chartTypes.fcf === "bar" ? (
                      <div className="h-[250px] w-full sm:h-[275px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={fcfData} margin={{ top: 16, right: 8, left: 0, bottom: 48 }} onClick={handleBarClick}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                            <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 9 }} angle={-24} textAnchor="end" interval={0} height={46} axisLine={false} tickLine={false} />
                            <YAxis tick={{ ...axisStyle, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => v >= 1000 ? (v / 1000).toFixed(1) + "B" : v + "M"} />
                            <Tooltip content={<RevTooltip />} cursor={{ fill: "#f8fafc" }} />
                            <Bar dataKey="value" name="Free cash flow" radius={[5, 5, 0, 0]}>
                              {fcfData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? GREEN : "#cbd5e1"} opacity={entry.isCurrent ? 1 : 0.72} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-[250px] w-full sm:h-[275px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={fcfData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={102} label={PieLabel} labelLine={false}>
                              {fcfData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? GREEN : PEER_COLORS[index % PEER_COLORS.length]} />)}
                            </Pie>
                            <Tooltip content={<RevTooltip />} />
                            <Legend iconSize={8} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </ChartCard>
                </div>
              )}
            </div>
          </section>

          {/* Company scale and peer capabilities */}
          <section className="space-y-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-indigo-600">Operating footprint</p>
              <h2 className="mt-1 text-[20px] font-black tracking-tight text-slate-950">Scale & competitive profile</h2>
              <p className="mt-1 text-[11px] text-slate-500">Workforce scale alongside relative performance across the available dimensions.</p>
            </div>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {employeeData.length > 1 && (
                <div className="relative min-w-0" onClick={() => setFlyoutPeer(null)}>
                  <ChartCard
                    title="Workforce scale"
                    subtitle="Reported employee headcount"
                    accent={INDIGO}
                    chartKey="workforce"
                    chartType={chartTypes.workforce}
                    rank={workforceRank ?? undefined}
                    rankTotal={employeeData.length}
                    {...sharedCardProps}
                  >
                    {chartTypes.workforce === "bar" ? (
                      <div className="h-[260px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={employeeData} layout="vertical" margin={{ top: 8, right: 26, left: 8, bottom: 4 }} onClick={handleBarClick}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
                            <XAxis type="number" tick={{ ...axisStyle, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v / 1000).toFixed(0) + "K"} />
                            <YAxis type="category" dataKey="name" tick={{ ...axisStyle, fontSize: 9 }} width={82} axisLine={false} tickLine={false} />
                            <Tooltip content={<CountTooltip />} cursor={{ fill: "#f8fafc" }} />
                            <Bar dataKey="value" name="Employees" radius={[0, 5, 5, 0]}>
                              {employeeData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? INDIGO : "#cbd5e1"} opacity={entry.isCurrent ? 1 : 0.72} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-[260px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={employeeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={104} label={PieLabel} labelLine={false}>
                              {employeeData.map((entry, index) => <Cell key={index} fill={entry.isCurrent ? INDIGO : PEER_COLORS[index % PEER_COLORS.length]} />)}
                            </Pie>
                            <Tooltip content={<CountTooltip />} />
                            <Legend iconSize={8} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </ChartCard>
                </div>
              )}

              {radarData.length > 0 && radarData.some((item) => item.score > 0) && (
                <ChartCard
                  title="Competitive profile"
                  subtitle="Company score relative to the best-performing peer in each dimension"
                  accent={BRAND}
                  chartKey="radar"
                  chartType="bar"
                  showTypeToggle={false}
                  {...sharedCardProps}
                >
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData} margin={{ top: 12, right: 28, left: 28, bottom: 8 }}>
                        <PolarGrid stroke="#e2e8f0" />
                        <PolarAngleAxis dataKey="metric" tick={{ fontSize: 9, fontWeight: 700, fill: "#64748b" }} />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 8, fill: "#94a3b8" }} tickCount={4} />
                        <Radar name={comp.name} dataKey="score" stroke={BRAND} fill={BRAND} fillOpacity={0.18} strokeWidth={2.5} dot={{ fill: BRAND, strokeWidth: 1, r: 3.5 }} />
                        <Tooltip content={<PctTooltip />} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="pb-1 text-center text-[9px] text-slate-400">100 = best value in the tracked peer set</p>
                </ChartCard>
              )}
            </div>
          </section>

          {/* Statements and margin details */}
          <section id="financials" className="financial-scroll grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
            <div className="min-w-0">
              <div className="mb-3">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-violet-600">Reported results</p>
                <h2 className="mt-1 text-[20px] font-black tracking-tight text-slate-950">Financial statement</h2>
                <p className="mt-1 text-[11px] text-slate-500">{comp.period} · {comp.source.type}</p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/80 px-4 py-3 text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400 sm:px-5">
                  <span>Metric</span>
                  <span className="text-right">Reported value</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {[
                    { label: "Revenue", metric: comp.revenue, bold: true },
                    { label: "Adjusted operating profit", metric: comp.adjustedOperatingProfit, bold: false },
                    { label: "Operating profit / EBIT", metric: comp.operatingProfit ?? comp.ebit, bold: false },
                    { label: "EBITDA", metric: comp.ebitda ?? comp.adjustedEbitda, bold: false },
                    { label: "Net profit", metric: comp.netProfitAttributable ?? comp.netProfit, bold: false },
                    { label: "Operating cash flow", metric: comp.operatingCashFlow, bold: false },
                    { label: "Free cash flow", metric: comp.freeCashFlow ?? comp.adjustedFreeCashFlow, bold: false },
                    { label: "Net debt", metric: comp.netDebt ?? comp.netFinancialDebt, bold: false },
                    { label: "Capital expenditure", metric: comp.capex ?? comp.netCapex, bold: false },
                  ].filter((row) => row.metric != null).map((row, index) => {
                    const revenue = comp.revenue?.value ?? 1;
                    const percentage = row.metric?.value && !row.bold && revenue ? ((row.metric.value / revenue) * 100).toFixed(1) : null;
                    return (
                      <div key={index} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3.5 transition hover:bg-slate-50/80 sm:px-5", row.bold && "bg-violet-50/50")}>
                        <div className="min-w-0">
                          <p className={cn("text-[11px] font-semibold text-slate-700", row.bold && "font-extrabold text-slate-950")}>{row.label}</p>
                          {percentage && <p className="mt-0.5 text-[9px] text-slate-400">{percentage}% of revenue</p>}
                        </div>
                        <p className={cn("text-right text-[11px] font-extrabold tabular-nums text-slate-900 sm:text-[12px]", row.bold && "text-[13px] sm:text-[15px]")}>
                          {displayMillions(row.metric ?? null)}
                        </p>
                      </div>
                    );
                  })}
                  {[
                    comp.revenue,
                    comp.adjustedOperatingProfit,
                    comp.operatingProfit ?? comp.ebit,
                    comp.ebitda ?? comp.adjustedEbitda,
                    comp.netProfitAttributable ?? comp.netProfit,
                    comp.operatingCashFlow,
                    comp.freeCashFlow ?? comp.adjustedFreeCashFlow,
                    comp.netDebt ?? comp.netFinancialDebt,
                    comp.capex ?? comp.netCapex,
                  ].every((metric) => metric == null) && (
                    <p className="px-5 py-8 text-center text-[11px] text-slate-400">No statement values are available for this period.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <div className="mb-3">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-700">Profitability</p>
                <h2 className="mt-1 text-[20px] font-black tracking-tight text-slate-950">Margin profile</h2>
                <p className="mt-1 text-[11px] text-slate-500">All disclosed margin measures for this company.</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                {[
                  { label: "Adjusted operating margin", value: comp.adjustedOperatingMargin, color: BRAND },
                  { label: "Adjusted EBITDA margin", value: comp.adjustedEbitdaMargin, color: TEAL },
                  { label: "EBITDA margin", value: comp.ebitdaMargin, color: GREEN },
                  { label: "EBIT margin", value: comp.ebitMargin, color: AMBER },
                ].filter((item) => item.value != null).length > 0 ? (
                  <div className="space-y-5">
                    {[
                      { label: "Adjusted operating margin", value: comp.adjustedOperatingMargin, color: BRAND },
                      { label: "Adjusted EBITDA margin", value: comp.adjustedEbitdaMargin, color: TEAL },
                      { label: "EBITDA margin", value: comp.ebitdaMargin, color: GREEN },
                      { label: "EBIT margin", value: comp.ebitMargin, color: AMBER },
                    ].filter((item) => item.value != null).map((item) => (
                      <div key={item.label}>
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <span className="text-[10px] font-bold text-slate-600">{item.label}</span>
                          <span className="text-[12px] font-black tabular-nums text-slate-900">{item.value!.toFixed(1)}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full" style={{ width: Math.min((item.value! / 30) * 100, 100) + "%", background: "linear-gradient(90deg, " + item.color + ", " + item.color + "aa)" }} />
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-slate-100 pt-3 text-[9px] text-slate-400">
                      <span>0%</span><span>15% reference</span><span>30%</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-[180px] items-center justify-center text-center text-[11px] text-slate-400">
                    Margin measures are not disclosed for this company.
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Insights and source evidence */}
          <section id="signals" className="financial-scroll grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
            <div className="min-w-0">
              <div className="mb-3">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-violet-600">Interpretation</p>
                <h2 className="mt-1 text-[20px] font-black tracking-tight text-slate-950">Intelligence highlights</h2>
                <p className="mt-1 text-[11px] text-slate-500">Signals and context extracted from the company’s reported financial information.</p>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {comp.highlights.map((highlight, index) => <Highlight key={index} text={highlight} index={index} />)}
              </div>
            </div>

            <aside id="sources" className="financial-scroll min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Evidence</p>
                  <h2 className="mt-1 text-[18px] font-black tracking-tight text-slate-950">Source & data quality</h2>
                </div>
                {comp.source.verified ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-extrabold text-emerald-700">Verified</span>
                ) : (
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-extrabold text-amber-700">Estimated</span>
                )}
              </div>
              <dl className="mt-5 space-y-3">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
                  <dt className="text-[10px] font-semibold text-slate-400">Reporting period</dt>
                  <dd className="text-right text-[10px] font-bold text-slate-700">{comp.period}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
                  <dt className="text-[10px] font-semibold text-slate-400">Document type</dt>
                  <dd className="max-w-[60%] text-right text-[10px] font-bold text-slate-700">{comp.source.type}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
                  <dt className="text-[10px] font-semibold text-slate-400">Verification</dt>
                  <dd className="text-right text-[10px] font-bold text-slate-700">{comp.source.verified ? "Official company source" : "Estimated / third-party"}</dd>
                </div>
              </dl>
              <a href={comp.source.url} target="_blank" rel="noreferrer" className="mt-4 flex items-center gap-2 break-all rounded-xl bg-slate-50 p-3 text-[10px] font-semibold leading-relaxed text-violet-700 transition hover:bg-violet-50">
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                {comp.source.url}
              </a>
              {comp.source.note && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/80 p-3 text-[10px] leading-relaxed text-amber-800">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {comp.source.note}
                </div>
              )}
            </aside>
          </section>

          {/* Explore another company without returning to the listing */}
          <section className="border-t border-slate-200 pt-6">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">Continue exploring</p>
                <h2 className="mt-1 text-[16px] font-black tracking-tight text-slate-900">Other companies</h2>
              </div>
              <Link href="/financials" className="text-[10px] font-extrabold text-violet-700 hover:text-violet-900">Back to all financials →</Link>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {financialUniverse.filter((company) => company.slug !== slug).map((company) => (
                <Link
                  key={company.slug}
                  href={"/financials/" + company.slug}
                  className="shrink-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[10px] font-bold text-slate-600 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
                >
                  {company.name}
                </Link>
              ))}
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
