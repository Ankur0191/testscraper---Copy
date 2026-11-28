"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, BrainCircuit, Building2, CheckCircle2,
  CircleAlert, Clock3, Compass, ExternalLink, FileText, Layers3, Radar,
  ShieldCheck, Sparkles, Target, TrendingUp, Zap,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie,
  PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";

type CompanyLite = { id: string; name: string; slug: string; is_primary: boolean };
type CoverageMetric = { label: string; value: number };
type ResearchRow = {
  id: string;
  competitor_id: string | null;
  company_slug: string;
  company_name: string;
  leap_theme: string;
  signal_type: string;
  classification: string;
  title: string;
  evidence: string;
  strategic_implication: string;
  recommended_action: string | null;
  geography: string | null;
  service_line: string | null;
  source_name: string;
  source_url: string;
  source_published_at: string | null;
  evidence_quality: string;
  confidence: number;
  priority: string;
  metrics: Record<string, any>;
};

type DevelopmentRow = {
  id: string;
  company_id: string | null;
  company_name: string | null;
  published_at: string | null;
  event_type: string | null;
  importance: number | null;
};

const CHART_COLORS = ["#e11d48", "#7c3aed", "#0284c7", "#0f9d82", "#d97706", "#64748b"];
const PRIORITY_SCORE: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };

function niceDate(value?: string | null) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function normalize(value?: string | null) {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function shortMonth(value: Date) {
  return value.toLocaleDateString("en", { month: "short" });
}

function priorityClass(priority: string) {
  if (priority === "critical") return "border-rose-200 bg-rose-50 text-rose-700";
  if (priority === "high") return "border-orange-200 bg-orange-50 text-orange-700";
  if (priority === "medium") return "border-amber-200 bg-amber-50 text-amber-700";
  return "border-slate-200 bg-slate-50 text-slate-600";
}

function classificationLabel(value: string) {
  if (value === "verified_fact") return "Verified source fact";
  if (value === "internal_signal") return "RivalMap source signal";
  return "Analyst synthesis";
}

export default function LeapStrategyPanel({
  organizationId,
  primaryCompany,
  companies,
  coverage,
}: {
  organizationId: string;
  primaryCompany: CompanyLite;
  companies: CompanyLite[];
  coverage: CoverageMetric[];
}) {
  const [research, setResearch] = useState<ResearchRow[]>([]);
  const [developments, setDevelopments] = useState<DevelopmentRow[]>([]);
  const [range, setRange] = useState("90");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      if (!SUPABASE_CONFIGURED) {
        setLoading(false);
        setError("Supabase is not configured in this deployment.");
        return;
      }
      try {
        const db = createClient() as any;
        const since = new Date(Date.now() - Number(range) * 24 * 60 * 60 * 1000).toISOString();
        const [researchResult, developmentResult] = await Promise.all([
          db.from("leap_strategy_research")
            .select("id,competitor_id,company_slug,company_name,leap_theme,signal_type,classification,title,evidence,strategic_implication,recommended_action,geography,service_line,source_name,source_url,source_published_at,evidence_quality,confidence,priority,metrics")
            .eq("organization_id", organizationId)
            .order("source_published_at", { ascending: false })
            .limit(100),
          Promise.all([
            db.from("developments")
              .select("id,company_id,company_name,published_at,event_type,importance")
              .in("company_id", companies.map((company) => company.slug).filter(Boolean))
              .gte("published_at", since)
              .order("published_at", { ascending: false })
              .limit(2000),
            db.from("developments")
              .select("id,company_id,company_name,published_at,event_type,importance")
              .in("company_name", companies.map((company) => company.name).filter(Boolean))
              .gte("published_at", since)
              .order("published_at", { ascending: false })
              .limit(2000),
          ]),
        ]);
        if (cancelled) return;
        if (researchResult.error) throw new Error(researchResult.error.message);
        setResearch((researchResult.data ?? []) as ResearchRow[]);
        const [byCompanyId, byCompanyName] = developmentResult;
        if (byCompanyId.error && byCompanyName.error) {
          setError("Curated research loaded; live development chart unavailable: " + byCompanyId.error.message);
          setDevelopments([]);
        } else {
          const merged = new Map<string, DevelopmentRow>();
          for (const row of [...(byCompanyId.data ?? []), ...(byCompanyName.data ?? [])] as DevelopmentRow[]) {
            merged.set(row.id, row);
          }
          setDevelopments([...merged.values()]);
          if (byCompanyId.error || byCompanyName.error) {
            setError("Some legacy development rows could not be queried; displaying available records only.");
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load LEAP research.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [organizationId, range, companies]);

  const bvResearch = useMemo(
    () => research.filter((row) => row.company_slug === primaryCompany.slug),
    [research, primaryCompany.slug]
  );
  const leapStrategy = bvResearch.find((row) => row.metrics?.portfolio_rotation_pct !== undefined);
  const q3Results = bvResearch.find((row) => row.metrics?.organic_growth_pct !== undefined);
  const peerActivity = useMemo(() => {
    const counts = new Map<string, number>();
    developments.forEach((row) => {
      const key = normalize(row.company_name);
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return companies
      .map((company) => ({ company: company.name, moves: counts.get(normalize(company.name)) ?? 0, primary: company.is_primary }))
      .filter((row) => row.moves > 0)
      .sort((a, b) => b.moves - a.moves)
      .slice(0, 8);
  }, [companies, developments]);

  const themeData = useMemo(() => {
    const counts = new Map<string, number>();
    research.forEach((row) => counts.set(row.leap_theme, (counts.get(row.leap_theme) ?? 0) + 1));
    return [...counts.entries()].map(([theme, value]) => ({ theme, value })).sort((a, b) => b.value - a.value);
  }, [research]);

  const trendData = useMemo(() => {
    const today = new Date();
    const monthCount = Math.max(1, Math.min(12, Math.ceil(Number(range) / 30)));
    const months = Array.from({ length: monthCount }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth() - (monthCount - 1 - index), 1);
      return { key: date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0"), month: shortMonth(date), bv: 0, peers: 0 };
    });
    const monthMap = new Map(months.map((month) => [month.key, month]));
    developments.forEach((row) => {
      if (!row.published_at) return;
      const date = new Date(row.published_at);
      if (Number.isNaN(date.getTime())) return;
      const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
      const point = monthMap.get(key);
      if (!point) return;
      if (normalize(row.company_name) === normalize(primaryCompany.name)) point.bv += 1;
      else point.peers += 1;
    });
    return months;
  }, [developments, primaryCompany.name, range]);

  const insights = useMemo(() => [...research]
    .sort((a, b) => (PRIORITY_SCORE[b.priority] ?? 0) - (PRIORITY_SCORE[a.priority] ?? 0)
      || new Date(b.source_published_at ?? 0).getTime() - new Date(a.source_published_at ?? 0).getTime())
    .slice(0, 4), [research]);

  const q3Divisions = useMemo(() => {
    const values = q3Results?.metrics?.division_growth_pct ?? {};
    return Object.entries(values).map(([division, value]) => ({ division, growth: Number(value) }));
  }, [q3Results]);

  const financialCoverage = coverage.find((entry) => /financial/i.test(entry.label))?.value ?? 0;
  const researchCoverage = coverage.filter((entry) => !/financial/i.test(entry.label));
  const portfolioRotation = Number(leapStrategy?.metrics?.portfolio_rotation_pct ?? 0);
  const aiAmbition = Number(leapStrategy?.metrics?.ai_revenue_ambition_eur_bn ?? 0);
  const organicGrowth = Number(q3Results?.metrics?.organic_growth_pct ?? 0);
  const totalSignals = developments.length;

  return (
    <section className="mb-5 space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#172554] via-[#263c82] to-[#5b21b6] p-5 text-white shadow-[0_12px_35px_rgba(30,41,99,0.16)] lg:p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border-[32px] border-white/5" />
        <div className="pointer-events-none absolute right-44 top-10 h-36 w-36 rounded-full border border-cyan-200/20" />
        <div className="relative flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-3xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-cyan-100">RivalMap · Executive Intelligence</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[9px] font-bold text-emerald-100"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Supabase connected</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">LEAP Strategy Intelligence</h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-5 text-indigo-100 sm:text-sm">What is changing across the TIC market, where Bureau Veritas is exposed, and which moves deserve executive attention.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-indigo-100">
              <span className="inline-flex items-center gap-1"><ShieldCheck size={12} /> Evidence-linked research</span>
              <span className="text-white/35">/</span>
              <span className="inline-flex items-center gap-1"><Radar size={12} /> Competitor signals</span>
              <span className="text-white/35">/</span>
              <span className="inline-flex items-center gap-1"><BrainCircuit size={12} /> Analyst interpretation separated</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[10px] font-bold text-indigo-100" htmlFor="leap-range">Signal window</label>
            <select id="leap-range" value={range} onChange={(event) => setRange(event.target.value)} className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-[11px] font-bold text-white outline-none [&>option]:text-slate-900">
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="180">Last 180 days</option>
              <option value="365">Last 12 months</option>
            </select>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800"><CircleAlert size={13} className="mr-1 inline" />{error}</div>}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="relative overflow-hidden rounded-xl border border-rose-100 bg-gradient-to-br from-white to-rose-50 p-4 shadow-sm">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wide text-rose-700">Portfolio rotated</span><Layers3 size={17} className="text-rose-500" /></div>
          <div className="mt-2 text-2xl font-black tracking-tight text-slate-950">{leapStrategy ? portfolioRotation.toFixed(0) + "%" : "—"}</div>
          <div className="mt-1 text-[10px] leading-4 text-slate-500">Since LEAP | 28 launch · reported by BV</div>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-cyan-100 bg-gradient-to-br from-white to-cyan-50 p-4 shadow-sm">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wide text-cyan-800">Q3 organic growth</span><TrendingUp size={17} className="text-cyan-600" /></div>
          <div className="mt-2 text-2xl font-black tracking-tight text-slate-950">{q3Results ? organicGrowth.toFixed(1) + "%" : "—"}</div>
          <div className="mt-1 text-[10px] leading-4 text-slate-500">BV Q3 2026 · organically</div>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-violet-100 bg-gradient-to-br from-white to-violet-50 p-4 shadow-sm">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wide text-violet-800">AI revenue ambition</span><BrainCircuit size={17} className="text-violet-600" /></div>
          <div className="mt-2 text-2xl font-black tracking-tight text-slate-950">{leapStrategy ? "€" + aiAmbition.toFixed(1) + "bn" : "—"}</div>
          <div className="mt-1 text-[10px] leading-4 text-slate-500">Target by {leapStrategy?.metrics?.ai_revenue_target_year ?? "—"} · not achieved revenue</div>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-amber-100 bg-gradient-to-br from-white to-amber-50 p-4 shadow-sm">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Market developments</span><Activity size={17} className="text-amber-600" /></div>
          <div className="mt-2 text-2xl font-black tracking-tight text-slate-950">{loading ? "…" : totalSignals.toLocaleString()}</div>
          <div className="mt-1 text-[10px] leading-4 text-slate-500">RivalMap records · selected time window</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1.1fr_0.9fr]">
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div><h3 className="text-[12px] font-extrabold text-slate-900">Competitor move volume</h3><p className="mt-0.5 text-[10px] text-slate-500">Developments captured in the selected window</p></div>
              <span className="rounded-md bg-blue-50 px-2 py-1 text-[9px] font-bold text-blue-700">Live database</span>
            </div>
            <div className="mt-3 h-[230px] w-full">
              {loading ? <div className="flex h-full items-center justify-center text-xs text-slate-400">Loading competitor activity…</div> : peerActivity.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peerActivity} layout="vertical" margin={{ top: 4, right: 14, left: 8, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="company" width={88} tick={{ fontSize: 9, fill: "#475569" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "#f8fafc" }} contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 11 }} />
                    <Bar dataKey="moves" name="Developments" radius={[0, 5, 5, 0]} barSize={16}>
                      {peerActivity.map((entry, index) => <Cell key={entry.company} fill={entry.primary ? "#e11d48" : CHART_COLORS[(index + 1) % CHART_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center text-xs text-slate-400">No peer development rows were returned for this window.</div>}
            </div>
            <p className="mt-2 text-[9px] leading-4 text-slate-400">Volume indicates monitoring coverage, not company performance or market share.</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div><h3 className="text-[12px] font-extrabold text-slate-900">LEAP theme coverage</h3><p className="mt-0.5 text-[10px] text-slate-500">Distribution of researched strategic signals</p></div>
            <div className="mt-2 h-[230px] w-full">
              {research.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={themeData} dataKey="value" nameKey="theme" cx="50%" cy="48%" innerRadius={54} outerRadius={88} paddingAngle={3}>
                      {themeData.map((entry, index) => <Cell key={entry.theme} fill={CHART_COLORS[index % CHART_COLORS.length]} stroke="#fff" strokeWidth={2} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 11 }} />
                    <Legend verticalAlign="bottom" height={34} iconType="circle" wrapperStyle={{ fontSize: 9 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center text-xs text-slate-400">{loading ? "Loading research themes…" : "No curated research records yet."}</div>}
            </div>
            <p className="mt-2 text-[9px] leading-4 text-slate-400">Counts represent seeded research notes, not total market activity.</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
            <div className="flex items-start justify-between gap-2">
              <div><h3 className="text-[12px] font-extrabold text-slate-900">Competitive signal velocity</h3><p className="mt-0.5 text-[10px] text-slate-500">Monthly development feed volume · BV vs all tracked peers</p></div>
              <span className="rounded-md bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">Observed activity</span>
            </div>
            <div className="mt-3 h-[190px] w-full">
              {trendData.some((row) => row.bv + row.peers > 0) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="bvArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e11d48" stopOpacity={0.25}/><stop offset="100%" stopColor="#e11d48" stopOpacity={0.02}/></linearGradient>
                      <linearGradient id="peerArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity={0.20}/><stop offset="100%" stopColor="#6366f1" stopOpacity={0.02}/></linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Area type="monotone" dataKey="bv" name="Bureau Veritas" stroke="#e11d48" fill="url(#bvArea)" strokeWidth={2.5} />
                    <Area type="monotone" dataKey="peers" name="Tracked peers" stroke="#6366f1" fill="url(#peerArea)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center text-xs text-slate-400">No dated developments returned in this window.</div>}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-rose-50 p-4 shadow-sm">
            <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white"><Sparkles size={16}/></span><div><h3 className="text-[12px] font-extrabold text-slate-900">What matters for Bureau Veritas</h3><p className="text-[9px] text-slate-500">RivalMap analyst interpretation of sourced signals</p></div></div>
            <div className="mt-3 space-y-3">
              {insights.slice(0, 3).map((row, index) => (
                <div key={row.id} className="rounded-lg border border-white bg-white/90 p-3 shadow-sm">
                  <div className="mb-1.5 flex items-center justify-between gap-2"><span className="text-[9px] font-extrabold uppercase tracking-wide text-indigo-700">Read-through {index + 1}</span><span className={"rounded-full border px-2 py-0.5 text-[8px] font-bold " + priorityClass(row.priority)}>{row.priority}</span></div>
                  <p className="text-[11px] font-extrabold leading-4 text-slate-900">{row.title}</p>
                  <p className="mt-1.5 text-[10px] leading-4 text-slate-600">{row.strategic_implication}</p>
                  {row.recommended_action && <p className="mt-2 border-l-2 border-indigo-300 pl-2 text-[10px] font-semibold leading-4 text-indigo-900">Investigate: {row.recommended_action}</p>}
                  <a href={row.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[9px] font-bold text-blue-700 hover:text-blue-900">{row.source_name} · {niceDate(row.source_published_at)} <ExternalLink size={10}/></a>
                </div>
              ))}
              {!loading && !insights.length && <p className="text-xs text-slate-500">No curated strategic research is available for this workspace yet.</p>}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2"><div><h3 className="text-[12px] font-extrabold text-slate-900">BV division growth</h3><p className="mt-0.5 text-[10px] text-slate-500">Q3 2026 organic growth, company reported</p></div><span className="rounded-md bg-cyan-50 px-2 py-1 text-[9px] font-bold text-cyan-700">Source fact</span></div>
            <div className="mt-3 h-[180px] w-full">
              {q3Divisions.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={q3Divisions} layout="vertical" margin={{ top: 2, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0"/>
                    <XAxis type="number" domain={[0, "dataMax + 2"]} tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(value) => value + "%"}/>
                    <YAxis type="category" dataKey="division" width={142} tick={{ fontSize: 8, fill: "#475569" }} axisLine={false} tickLine={false}/>
                    <Tooltip formatter={(value) => [String(value) + "%", "Organic growth"]} contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 10 }}/>
                    <Bar dataKey="growth" name="Organic growth" radius={[0, 5, 5, 0]} barSize={15}>
                      {q3Divisions.map((entry, index) => <Cell key={entry.division} fill={index === 0 ? "#e11d48" : CHART_COLORS[(index + 1) % CHART_COLORS.length]}/>)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center text-xs text-slate-400">No BV division growth data recorded.</div>}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><h3 className="text-[12px] font-extrabold text-slate-900">Evidence coverage</h3><span className="text-[9px] font-bold text-slate-400">Primary company</span></div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {researchCoverage.map((entry) => (
                <div key={entry.label} className="rounded-lg bg-slate-50 px-3 py-2">
                  <div className="text-lg font-black tabular-nums text-slate-900">{entry.value.toLocaleString()}</div>
                  <div className="text-[9px] font-semibold text-slate-500">{entry.label}</div>
                </div>
              ))}
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                <div className="text-lg font-black tabular-nums text-amber-800">{financialCoverage.toLocaleString()}</div>
                <div className="text-[9px] font-semibold text-amber-800">Financial records</div>
              </div>
            </div>
            <p className="mt-2 text-[9px] leading-4 text-slate-500">A zero means no record is currently loaded in the financial registers; it is not a statement that the company has no financial activity.</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div><h3 className="text-[13px] font-extrabold text-slate-900">Research desk · evidence-linked moves</h3><p className="mt-0.5 text-[10px] text-slate-500">Official sources and RivalMap signals, with interpretation shown separately</p></div>
          <span className="text-[9px] font-bold text-slate-400">{research.length} curated records · refreshed {niceDate(new Date().toISOString())}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {research.slice(0, 6).map((row) => (
            <article key={row.id} className="rounded-lg border border-slate-200 p-3 transition hover:border-indigo-200 hover:shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="rounded-md bg-slate-900 px-2 py-1 text-[9px] font-extrabold text-white">{row.company_name}</span><span className="text-[9px] font-bold text-slate-500">{row.leap_theme}</span></div>
                <span className={"rounded-full border px-2 py-0.5 text-[8px] font-bold " + priorityClass(row.priority)}>{row.priority} priority</span>
              </div>
              <h4 className="mt-2 text-[11px] font-extrabold leading-4 text-slate-900">{row.title}</h4>
              <p className="mt-1.5 text-[10px] leading-4 text-slate-600">{row.evidence}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="text-[8px] font-bold text-emerald-700">{classificationLabel(row.classification)} · {Math.round(Number(row.confidence || 0) * 100)}% confidence</span>
                <a href={row.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[9px] font-bold text-blue-700 hover:underline">Open source <ExternalLink size={10}/></a>
              </div>
            </article>
          ))}
          {!loading && !research.length && <p className="text-xs text-slate-500">No research rows are available.</p>}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-[9px] leading-4 text-slate-500">
          <span className="inline-flex items-center gap-1 font-extrabold text-slate-700"><ShieldCheck size={12}/> Evidence integrity</span>
          <span>Peer-move counts reflect RivalMap development records. LEAP objectives and company announcements are cited to official sources. Strategic implications and actions are analyst synthesis, not company guidance.</span>
        </div>
      </div>
    </section>
  );
}
