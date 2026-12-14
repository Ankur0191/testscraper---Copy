"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BrainCircuit,
  Building2,
  ExternalLink,
  Globe2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import CompanyLogo from "@/components/ui/CompanyLogo";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";

type CompanyLite = {
  id: string;
  name: string;
  slug: string;
  domain?: string | null;
  logo_url?: string | null;
  is_primary: boolean;
};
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
type OpportunityAssessment = {
  id: string;
  opportunity_key: string;
  opportunity_name: string;
  market_attractiveness: number;
  bv_competitive_advantage: number;
  market_evidence: string;
  bv_evidence: string;
  assessment_rationale: string;
  recommended_action: string | null;
  confidence: number;
  assessment_basis: string;
  review_status: string;
  source_research_ids: string[];
  source_urls: Array<{ company: string; url: string }>;
};
type DevelopmentRow = {
  id: string;
  company_id: string | null;
  company_name: string | null;
  published_at: string | null;
  event_type: string | null;
  importance: number | null;
};

const NAVY = "#0F1D32";
const RED = "#C8102E";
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

function PanelHeading({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
      <div className="min-w-0">
        <h3 className="text-[12px] font-extrabold tracking-[-0.01em] text-[#142238]">{title}</h3>
        <p className="mt-0.5 text-[9px] leading-4 text-slate-500">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function OpportunityPoint(props: any) {
  const { cx, cy, payload } = props;
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={10} fill="#C8102E" stroke="#FFFFFF" strokeWidth={2.5}/>
      <text x={cx} y={cy + 3.2} textAnchor="middle" fontSize={8} fontWeight={800} fill="#FFFFFF">
        {payload?.rank ?? ""}
      </text>
    </g>
  );
}

function OpportunityTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as OpportunityAssessment & { plotMarket: number; plotAdvantage: number; rank: number };
  if (!row) return null;
  return (
    <div className="max-w-[260px] rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
      <div className="text-[10px] font-extrabold text-[#142238]">{row.opportunity_name}</div>
      <div className="mt-1 grid grid-cols-2 gap-2 text-[9px]">
        <div><span className="block text-slate-400">Market attractiveness</span><strong className="text-slate-800">{row.market_attractiveness}/5</strong></div>
        <div><span className="block text-slate-400">BV advantage</span><strong className="text-slate-800">{row.bv_competitive_advantage}/5</strong></div>
      </div>
      <p className="mt-2 text-[9px] leading-4 text-slate-600">{row.assessment_rationale}</p>
      <p className="mt-2 text-[8px] font-semibold text-amber-700">Provisional analyst assessment · {Math.round(Number(row.confidence) * 100)}% evidence confidence</p>
    </div>
  );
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
  const [opportunities, setOpportunities] = useState<OpportunityAssessment[]>([]);
  const [developments, setDevelopments] = useState<DevelopmentRow[]>([]);
  const [range, setRange] = useState("90");
  useEffect(() => {
    function reveal() {
      const id = window.location.hash.slice(1);
      if (["positioning","opportunities","coverage","recommendations"].includes(id))
        document.getElementById(id)?.scrollIntoView({block:"start"});
    }
    reveal();
    window.addEventListener("hashchange",reveal);
    return () => window.removeEventListener("hashchange",reveal);
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [assistantReply, setAssistantReply] = useState<string | null>(null);
  const [assistantEvidence, setAssistantEvidence] = useState<ResearchRow[]>([]);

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
        const [researchResult, opportunityResult, developmentResult] = await Promise.all([
          db.from("leap_strategy_research")
            .select("id,competitor_id,company_slug,company_name,leap_theme,signal_type,classification,title,evidence,strategic_implication,recommended_action,geography,service_line,source_name,source_url,source_published_at,evidence_quality,confidence,priority,metrics")
            .eq("organization_id", organizationId)
            .gte("source_published_at", since)
            .order("source_published_at", { ascending: false })
            .limit(100),
          db.from("leap_opportunity_assessments")
            .select("id,opportunity_key,opportunity_name,market_attractiveness,bv_competitive_advantage,market_evidence,bv_evidence,assessment_rationale,recommended_action,confidence,assessment_basis,review_status,source_research_ids,source_urls")
            .eq("organization_id", organizationId)
            .order("market_attractiveness", { ascending: false })
            .order("bv_competitive_advantage", { ascending: false }),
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
        if (opportunityResult.error) {
          setError("Opportunity assessments could not be loaded: " + opportunityResult.error.message);
          setOpportunities([]);
        } else {
          setOpportunities((opportunityResult.data ?? []) as OpportunityAssessment[]);
        }
        const [byCompanyId, byCompanyName] = developmentResult;
        if (byCompanyId.error && byCompanyName.error) {
          setError("Curated research loaded; live development coverage is unavailable: " + byCompanyId.error.message);
          setDevelopments([]);
        } else {
          const merged = new Map<string, DevelopmentRow>();
          for (const row of [...(byCompanyId.data ?? []), ...(byCompanyName.data ?? [])] as DevelopmentRow[]) {
            merged.set(row.id, row);
          }
          setDevelopments([...merged.values()]);
          if (byCompanyId.error || byCompanyName.error) {
            setError("Some legacy development rows could not be queried; available records are shown.");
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
    () => research.filter((row) => normalize(row.company_slug) === normalize(primaryCompany.slug)),
    [research, primaryCompany.slug]
  );
  const leapStrategy = bvResearch.find((row) => row.metrics?.portfolio_rotation_pct !== undefined);
  const q3Results = bvResearch.find((row) => row.metrics?.organic_growth_pct !== undefined);
  const portfolioRotation = Number(leapStrategy?.metrics?.portfolio_rotation_pct ?? 0);
  const aiAmbition = Number(leapStrategy?.metrics?.ai_revenue_ambition_eur_bn ?? 0);
  const organicGrowth = Number(q3Results?.metrics?.organic_growth_pct ?? 0);

  const companyRows = useMemo(() => {
    return companies.map((company) => {
      const key = normalize(company.slug);
      const companyResearch = research.filter((row) => normalize(row.company_slug) === key);
      const companyMoves = developments.filter((row) =>
        normalize(row.company_name) === normalize(company.name) || normalize(row.company_id) === key
      );
      const confidenceValues = companyResearch
        .map((row) => Number(row.confidence))
        .filter((value) => Number.isFinite(value) && value > 0);
      const confidence = confidenceValues.length
        ? Math.round(confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length * 100)
        : null;
      const latestDate = companyResearch
        .map((row) => row.source_published_at)
        .filter(Boolean)
        .sort((a, b) => new Date(b as string).getTime() - new Date(a as string).getTime())[0] ?? null;
      return {
        id: company.id,
        name: company.name,
        domain: company.domain ?? null,
        logo_url: company.logo_url ?? null,
        primary: company.is_primary || key === normalize(primaryCompany.slug),
        moves: companyMoves.length,
        researchCount: companyResearch.length,
        confidence,
        latestDate,
      };
    }).sort((a, b) =>
      Number(b.primary) - Number(a.primary) ||
      b.moves - a.moves ||
      b.researchCount - a.researchCount
    );
  }, [companies, developments, research, primaryCompany.slug]);

  const opportunityData = useMemo(() => {
    const positions = new Map<string, number>();
    const offsets = [
      [0, 0], [-0.16, 0.14], [0.16, -0.14], [0.16, 0.14], [-0.16, -0.14], [0, 0.20],
    ];
    return opportunities.map((row, index) => {
      const key = `${row.market_attractiveness}:${row.bv_competitive_advantage}`;
      const duplicateIndex = positions.get(key) ?? 0;
      positions.set(key, duplicateIndex + 1);
      const [dx, dy] = offsets[duplicateIndex % offsets.length];
      return {
        ...row,
        rank: index + 1,
        plotMarket: Math.max(1.04, Math.min(4.96, row.market_attractiveness + dx)),
        plotAdvantage: Math.max(1.04, Math.min(4.96, row.bv_competitive_advantage + dy)),
      };
    });
  }, [opportunities]);

  const themeData = useMemo(() => {
    const counts = new Map<string, number>();
    research.forEach((row) => counts.set(row.leap_theme || "Unclassified", (counts.get(row.leap_theme || "Unclassified") ?? 0) + 1));
    return [...counts.entries()]
      .map(([theme, count]) => ({ theme, count, share: research.length ? Math.round(count / research.length * 100) : 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [research]);

  const recentActivity = useMemo(() => [...research]
    .sort((a, b) => new Date(b.source_published_at ?? 0).getTime() - new Date(a.source_published_at ?? 0).getTime())
    .slice(0, 5), [research]);

  const primaryRecommendation = useMemo(() => [...bvResearch]
    .sort((a, b) => (PRIORITY_SCORE[b.priority] ?? 0) - (PRIORITY_SCORE[a.priority] ?? 0)
      || new Date(b.source_published_at ?? 0).getTime() - new Date(a.source_published_at ?? 0).getTime())[0] ?? null,
    [bvResearch]
  );

  const totalSignals = developments.length;
  const totalResearch = research.length;
  const companySourceTotal = coverage.reduce((sum, item) => sum + item.value, 0);

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = normalize(question.trim());
    if (!query) return;
    const tokens = question.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
    const matched = research
      .map((row) => {
        const haystack = normalize([
          row.company_name, row.leap_theme, row.signal_type, row.title,
          row.evidence, row.strategic_implication, row.recommended_action ?? "",
        ].join(" "));
        const score = tokens.reduce((sum, token) => sum + (haystack.includes(normalize(token)) ? 1 : 0), 0);
        return { row, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || (PRIORITY_SCORE[b.row.priority] ?? 0) - (PRIORITY_SCORE[a.row.priority] ?? 0))
      .slice(0, 3)
      .map((entry) => entry.row);
    setAssistantEvidence(matched);
    setAssistantReply(matched.length
      ? "I found " + matched.length + " relevant evidence record" + (matched.length === 1 ? "" : "s") + " in the current LEAP research set. The strongest match is: " + matched[0].strategic_implication
      : "I couldn't find a matching record in the current LEAP research set. Try a company name, a LEAP theme, or a phrase from a known development. This is an evidence lookup, not a conclusion that the topic has no market activity.");
  }

  const darkCard = "min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,29,50,0.05)]";
  const neutralTag = "inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[8px] font-bold text-slate-600";

  return (
    <section className="space-y-3.5 pb-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 bg-transparent pb-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[9px] font-semibold text-slate-500">
            <span>RivalMap</span><span className="text-slate-300">/</span>
            <span>{primaryCompany.name}</span><span className="text-slate-300">/</span>
            <span className="text-[#C8102E]">LEAP Strategy</span>
          </div>
          <h2 className="text-[21px] font-black tracking-[-0.035em] text-[#142238] sm:text-[24px]">Strategic Intelligence Canvas</h2>
          <p className="mt-1 text-[10px] leading-4 text-slate-600 sm:text-[11px]">A company-wise view of competitive movement, opportunity signals and LEAP priorities.</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[8px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-1 text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"/> Supabase connected</span>
            <span>{totalSignals.toLocaleString()} developments</span>
            <span className="text-slate-300">·</span>
            <span>{totalResearch.toLocaleString()} LEAP research records</span>
            <span className="text-slate-300">·</span>
            <span>{companySourceTotal.toLocaleString()} company source records</span>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[94px]">
            <div className="mb-1 text-[8px] font-bold text-slate-600">Industry</div>
            <div className="flex h-8 items-center justify-between rounded-md border border-slate-300 bg-white px-2.5 text-[10px] font-semibold text-[#142238] shadow-sm">
              <span className="inline-flex items-center gap-1.5"><Building2 size={12} className="text-slate-500"/> TIC</span>
              <span className="text-slate-400">⌄</span>
            </div>
          </div>
          <div className="min-w-[96px]">
            <div className="mb-1 text-[8px] font-bold text-slate-600">Region</div>
            <div className="flex h-8 items-center justify-between rounded-md border border-slate-300 bg-white px-2.5 text-[10px] font-semibold text-[#142238] shadow-sm">
              <span className="inline-flex items-center gap-1.5"><Globe2 size={12} className="text-slate-500"/> Global</span>
              <span className="text-slate-400">⌄</span>
            </div>
          </div>
          <label className="min-w-[122px]">
            <span className="mb-1 block text-[8px] font-bold text-slate-600">Timeframe</span>
            <select
              value={range}
              onChange={(event) => setRange(event.target.value)}
              className="h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 text-[10px] font-semibold text-[#142238] shadow-sm outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-rose-100"
            >
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="180">Last 180 days</option>
              <option value="365">Last 12 months</option>
            </select>
          </label>
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[9px] font-semibold leading-4 text-amber-800">
          <AlertCircle size={13} className="mt-0.5 shrink-0"/>{error}
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-3">
        <article id="positioning" style={{scrollMarginTop:24}} className={darkCard}>
          <PanelHeading
            title="Competitor Performance & Coverage"
            subtitle="Observed activity and evidence available in the selected window"
            action={<span className={neutralTag}>Live database</span>}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[330px] table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[8px] font-extrabold text-slate-600">
                  <th className="w-[22%] px-2 py-2">Logo</th>
                  <th className="w-[26%] px-1.5 py-2 text-right">Moves</th>
                  <th className="w-[26%] px-1.5 py-2 text-right">Research</th>
                  <th className="w-[26%] px-1.5 py-2 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {companyRows.slice(0, 6).map((row) => (
                  <tr key={row.id} className={"border-b border-slate-100 last:border-0 " + (row.primary ? "bg-rose-50/60" : "")}>
                    <td className="px-2 py-1.5">
                      <span className="inline-flex items-center gap-1.5" title={row.primary ? `${row.name} · Primary company` : row.name}>
                        <CompanyLogo
                          name={row.name}
                          companyId={row.id}
                          domain={row.domain}
                          logoUrl={row.logo_url}
                          size={28}
                          compact
                          className={row.primary ? "border-[#C8102E] ring-1 ring-rose-200" : ""}
                        />
                        {row.primary && <span className="sr-only">{row.name}, primary company</span>}
                      </span>
                    </td>
                    <td className="px-1.5 py-2 text-right text-[10px] font-bold tabular-nums text-slate-700">{row.moves}</td>
                    <td className="px-1.5 py-2 text-right text-[10px] font-bold tabular-nums text-slate-700">{row.researchCount}</td>
                    <td className="px-1.5 py-2 text-right text-[10px] font-bold tabular-nums text-slate-700">{row.confidence === null ? "—" : row.confidence + "%"}</td>
                  </tr>
                ))}
                {!companyRows.length && (
                  <tr><td colSpan={4} className="px-2 py-8 text-center text-[10px] text-slate-400">{loading ? "Loading competitor coverage…" : "No competitor coverage in this timeframe."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[8px] leading-4 text-slate-400">Move counts describe ingested developments, not market share or company performance. Confidence is the mean of available research confidence values.</p>
        </article>

        <article id="opportunities" style={{scrollMarginTop:24}} className={darkCard}>
          <PanelHeading
            title="Opportunity Matrix"
            subtitle="Market attractiveness vs Bureau Veritas' competitive advantage"
            action={<span className={neutralTag}>Analyst view · provisional</span>}
          />
          <div className="mb-1 flex items-center justify-between text-[8px] text-slate-500">
            <span>↑ BV competitive advantage</span>
            <span>Scale: 1–5</span>
          </div>
          <div className="h-[220px] min-w-0 w-full overflow-hidden">
            {opportunityData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 14, bottom: 26, left: 4 }}>
                  <CartesianGrid stroke="#E5EAF0" strokeDasharray="3 3"/>
                  <XAxis
                    type="number"
                    dataKey="plotMarket"
                    name="Market attractiveness"
                    domain={[1, 5]}
                    ticks={[1, 2, 3, 4, 5]}
                    tick={{ fontSize: 8, fill: "#64748b" }}
                    axisLine={{ stroke: "#94a3b8" }}
                    tickLine={false}
                    tickMargin={7}
                    allowDecimals={false}
                    label={{ value: "Market attractiveness", position: "insideBottom", offset: -16, fontSize: 8, fill: "#64748b" }}
                  />
                  <YAxis
                    type="number"
                    dataKey="plotAdvantage"
                    name="BV competitive advantage"
                    domain={[1, 5]}
                    ticks={[1, 2, 3, 4, 5]}
                    tick={{ fontSize: 8, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={7}
                    width={26}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3", stroke: "#94a3b8" }}
                    content={<OpportunityTooltip/>}
                  />
                  <Scatter
                    name="Strategic opportunities"
                    data={opportunityData}
                    shape={<OpportunityPoint/>}
                    isAnimationActive={false}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-center text-[10px] text-slate-400">
                {loading ? "Building opportunity matrix…" : "No evidence-linked opportunity assessments are available."}
              </div>
            )}
          </div>
          <div className="mt-1 grid grid-cols-1 gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2 sm:grid-cols-2">
            {opportunityData.map((row) => (
              <div key={row.id} className="flex min-w-0 items-start gap-2" title={row.opportunity_name}>
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#C8102E] text-[8px] font-extrabold text-white">{row.rank}</span>
                <span className="min-w-0 truncate text-[8px] font-semibold text-slate-600">{row.opportunity_name}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[8px] leading-4 text-slate-400">
            Scores are provisional analyst assessments based on linked company evidence, not independently measured market-size data or BV management targets. Points at identical scores are slightly offset for readability; tooltips show the underlying 1–5 scores.
          </p>
        </article>

        <article id="coverage" style={{scrollMarginTop:24}} className={darkCard}>
          <PanelHeading
            title="LEAP Priorities – Research Coverage"
            subtitle="Share of curated research by strategic theme"
            action={<span className={neutralTag}>{totalResearch} records</span>}
          />
          <div className="space-y-4 pt-1">
            {themeData.map((item, index) => (
              <div key={item.theme}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[9px] font-bold text-[#18263b]">{item.theme}</span>
                  <span className="shrink-0 text-[9px] font-extrabold tabular-nums text-slate-700">{item.share}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-[#C8102E]" style={{ width: item.share + "%" }}/>
                </div>
                <div className="mt-1 text-[8px] text-slate-400">{item.count} evidence {item.count === 1 ? "record" : "records"}</div>
              </div>
            ))}
            {!themeData.length && (
              <div className="flex h-[170px] items-center justify-center text-center text-[10px] text-slate-400">{loading ? "Loading LEAP research…" : "No LEAP themes have been researched for this timeframe."}</div>
            )}
          </div>
          <div className="mt-3 rounded-md border border-amber-100 bg-amber-50 px-2.5 py-2 text-[8px] leading-4 text-amber-800">
            Research coverage is not execution progress. No delivery percentages are stored in the current source register.
          </div>
        </article>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-3">
        <article id="recommendations" style={{scrollMarginTop:24}} className={darkCard}>
          <PanelHeading
            title="Strategic Recommendation"
            subtitle="Primary-company read-through from the strongest available evidence"
            action={<span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-[8px] font-extrabold text-[#B50E2B]"><Sparkles size={10}/> Analyst synthesis</span>}
          />
          {primaryRecommendation ? (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className={"rounded-full border px-2 py-0.5 text-[8px] font-bold " + priorityClass(primaryRecommendation.priority)}>{primaryRecommendation.priority} priority</span>
                <span className="text-[8px] font-semibold text-slate-500">{primaryRecommendation.leap_theme}</span>
              </div>
              <h4 className="text-[12px] font-extrabold leading-[1.4] text-[#142238]">{primaryRecommendation.title}</h4>
              <p className="mt-2 text-[9px] leading-[1.65] text-slate-600">{primaryRecommendation.strategic_implication}</p>
              {primaryRecommendation.recommended_action && (
                <div className="mt-2.5 border-l-[3px] border-[#C8102E] bg-rose-50/70 px-2.5 py-2 text-[9px] leading-[1.55] text-slate-700">
                  <span className="font-extrabold text-[#B40F2B]">Recommended follow-up: </span>{primaryRecommendation.recommended_action}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <span className="text-[8px] font-semibold text-slate-400">{classificationLabel(primaryRecommendation.classification)} · {Math.round(Number(primaryRecommendation.confidence || 0) * 100)}% confidence</span>
                <a href={primaryRecommendation.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#C8102E] px-2.5 py-1.5 text-[8px] font-extrabold text-white transition hover:bg-[#A90D27]">View evidence <ArrowUpRight size={10}/></a>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                  <div className="text-[8px] font-bold uppercase tracking-wide text-slate-500">Portfolio rotated</div>
                  <div className="mt-1 text-[17px] font-black text-[#142238]">{leapStrategy ? portfolioRotation.toFixed(0) + "%" : "—"}</div>
                  <div className="text-[7px] text-slate-400">LEAP | 28 reported by BV</div>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                  <div className="text-[8px] font-bold uppercase tracking-wide text-slate-500">Q3 organic growth</div>
                  <div className="mt-1 text-[17px] font-black text-[#142238]">{q3Results ? organicGrowth.toFixed(1) + "%" : "—"}</div>
                  <div className="text-[7px] text-slate-400">Company-reported result</div>
                </div>
              </div>
              {leapStrategy && (
                <p className="mt-2 text-[8px] leading-4 text-slate-400">AI revenue ambition: €{aiAmbition.toFixed(1)}bn by {leapStrategy.metrics?.ai_revenue_target_year ?? "—"} — target, not achieved revenue.</p>
              )}
            </>
          ) : (
            <div className="flex min-h-[180px] items-center justify-center text-center text-[10px] text-slate-400">{loading ? "Preparing the primary-company read-through…" : "No primary-company research record is available in this time window."}</div>
          )}
        </article>

        <article className={darkCard}>
          <PanelHeading
            title="Recent Strategic Activity"
            subtitle="Latest evidence-linked competitor and market developments"
            action={<span className={neutralTag}>{recentActivity.length} shown</span>}
          />
          <div className="relative space-y-0.5">
            {recentActivity.map((row, index) => (
              <div key={row.id} className="relative grid grid-cols-[13px_minmax(0,1fr)] gap-2.5 pb-3 last:pb-0">
                <div className="relative flex justify-center">
                  {index !== recentActivity.length - 1 && <span className="absolute top-2.5 h-full w-px bg-slate-200"/>}
                  <span className="relative mt-1 h-2 w-2 rounded-full border-2 border-white bg-[#C8102E] shadow-[0_0_0_1px_#C8102E]"/>
                </div>
                <div className="min-w-0">
                  <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[8px] font-semibold text-slate-500">{niceDate(row.source_published_at)}</span>
                    {(() => {
                      const company = companies.find((item) =>
                        normalize(item.slug) === normalize(row.company_slug) ||
                        normalize(item.name) === normalize(row.company_name)
                      );
                      return (
                        <CompanyLogo
                          name={row.company_name}
                          companyId={company?.id}
                          domain={company?.domain}
                          logoUrl={company?.logo_url}
                          size={23}
                          compact
                          className="border-slate-200"
                        />
                      );
                    })()}
                  </div>
                  <a href={row.source_url} target="_blank" rel="noreferrer" className="block text-[9px] font-extrabold leading-[1.45] text-[#142238] hover:text-[#C8102E]">{row.title}</a>
                  <p className="mt-0.5 line-clamp-2 text-[8px] leading-[1.5] text-slate-500">{row.evidence}</p>
                </div>
              </div>
            ))}
            {!recentActivity.length && (
              <div className="flex min-h-[180px] items-center justify-center text-center text-[10px] text-slate-400">{loading ? "Loading recent developments…" : "No research activity recorded in this timeframe."}</div>
            )}
          </div>
          <div className="mt-3 border-t border-slate-100 pt-2 text-[8px] text-slate-400">Official sources and RivalMap signals retain their evidence labels and source links.</div>
        </article>

        <article className="flex min-h-[330px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,29,50,0.05)]">
          <div className="flex items-center justify-between gap-2 bg-[#0F1D32] px-3.5 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles size={15} className="shrink-0 text-rose-300"/>
              <div className="min-w-0">
                <h3 className="text-[11px] font-extrabold">Ask RivalMap AI</h3>
                <p className="text-[8px] text-slate-300">Evidence-linked intelligence lookup</p>
              </div>
            </div>
            <span className="rounded border border-white/15 bg-white/10 px-1.5 py-1 text-[7px] font-bold text-slate-200">Research mode</span>
          </div>
          <div className="flex-1 space-y-2.5 bg-[#F8FAFC] p-3">
            <div className="ml-auto max-w-[92%] rounded-lg border border-slate-200 bg-white px-3 py-2 text-[9px] leading-[1.5] text-slate-700 shadow-sm">
              What should {primaryCompany.name} prioritise under the LEAP strategy?
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#C8102E] text-white"><BrainCircuit size={12}/></span>
              <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[9px] leading-[1.55] text-slate-700 shadow-sm">
                {assistantReply ?? (primaryRecommendation
                  ? "The current evidence set highlights " + primaryRecommendation.leap_theme + ". " + primaryRecommendation.strategic_implication
                  : "Ask about a competitor, LEAP theme or evidence record to find relevant intelligence in this workspace.")}
                {!assistantReply && <p className="mt-1 text-[8px] text-slate-400">This preview retrieves and summarises matching research records; generated model responses are not connected here yet.</p>}
              </div>
            </div>
            {assistantEvidence.length > 0 && (
              <div className="ml-8 space-y-1.5">
                {assistantEvidence.map((row) => (
                  <a key={row.id} href={row.source_url} target="_blank" rel="noreferrer" className="flex items-start justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-[8px] font-semibold text-[#142238] hover:border-[#C8102E]">
                    <span className="min-w-0"><span className="block truncate text-[7px] font-bold text-[#C8102E]">{row.company_name} · {row.leap_theme}</span>{row.title}</span>
                    <ExternalLink size={10} className="mt-0.5 shrink-0 text-slate-400"/>
                  </a>
                ))}
              </div>
            )}
          </div>
          <form onSubmit={submitQuestion} className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5">
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about a company, theme or development…"
              aria-label="Ask RivalMap about a company, theme or development"
              className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-[9px] text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#C8102E] focus:ring-2 focus:ring-rose-100"
            />
            <button type="submit" disabled={!question.trim()} aria-label="Search evidence" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#C8102E] text-white transition hover:bg-[#A90D27] disabled:cursor-not-allowed disabled:opacity-40">
              <ArrowUpRight size={15}/>
            </button>
          </form>
        </article>
      </div>

      <footer className="flex flex-wrap items-start gap-2 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-[8px] leading-4 text-slate-500">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-[#C8102E]"/>
        <span><strong className="text-slate-700">Evidence integrity:</strong> Activity and research counts reflect the currently ingested Supabase records. Confidence is displayed only where supplied. Research coverage is not execution progress, and strategic implications are analyst synthesis rather than company guidance.</span>
      </footer>
    </section>
  );
}
