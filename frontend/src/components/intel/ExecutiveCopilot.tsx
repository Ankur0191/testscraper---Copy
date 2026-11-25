"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  BrainCircuit,
  Lightbulb,
  Maximize2,
  RadioTower,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import type { IntelligenceSignal } from "@/lib/types";
import { normalizeSearchText } from "@/lib/intelligence/normalization";

type CompetitorEntry = {
  slug: string;
  name: string;
  signalCount: number;
  growthLabel?: string | null;
  growthPositive?: boolean | null;
};

type CountEntry = [string, number];

type CopilotReply = {
  heading: string;
  summary: string;
  evidence: IntelligenceSignal[];
  note?: string;
};

type Props = {
  intelligence: IntelligenceSignal[];
  recentSignals: IntelligenceSignal[];
  themeCounts: CountEntry[];
  competitorRows: CompetitorEntry[];
  geographyCounts: CountEntry[];
  onSelectCompetitor: (name: string) => void;
  onOpenExplorer: () => void;
};

function makeReply(
  prompt: string,
  intelligence: IntelligenceSignal[],
  recentSignals: IntelligenceSignal[],
  themeCounts: CountEntry[],
  competitorRows: CompetitorEntry[],
  geographyCounts: CountEntry[],
): CopilotReply {
  const query = normalizeSearchText(prompt);
  const category = themeCounts[0];
  const competitor = competitorRows[0];
  const geography = geographyCounts[0];

  const matchedCompetitor = competitorRows.find((item) =>
    query.includes(normalizeSearchText(item.name))
  );

  if (matchedCompetitor) {
    const evidence = intelligence
      .filter((item) => item.company.slug === matchedCompetitor.slug)
      .slice(0, 3);
    return {
      heading: `${matchedCompetitor.name} · competitive snapshot`,
      summary: `${matchedCompetitor.name} has ${matchedCompetitor.signalCount.toLocaleString()} matching signals in the current view. The activity comparison is ${matchedCompetitor.growthLabel || "not available"} against the previous period. Review the linked records before drawing a conclusion.`,
      evidence,
      note: "Signal volume measures observed activity, not market share or competitive performance.",
    };
  }

  if (/risk|threat|regulat|compliance|pricing|exposure/.test(query)) {
    const evidence = recentSignals.filter((item) => {
      const text = normalizeSearchText([item.type, item.category, item.pillar, item.title, item.summary].filter(Boolean).join(" "));
      return /risk|threat|regulat|compliance|pricing|lawsuit|penalty|investigation/.test(text);
    }).slice(0, 3);
    return {
      heading: "Risk and regulatory watch",
      summary: evidence.length
        ? `Found ${evidence.length} recent records tagged or described with risk, regulatory, compliance or pricing language in the current seven-day feed. These are evidence candidates for review, not an AI risk score.`
        : "No recent records in the current feed matched the risk, regulatory, compliance or pricing watch terms. This does not mean the market is risk-free.",
      evidence,
      note: "Classification is keyword-led and should be reviewed by an analyst.",
    };
  }

  if (/trend|emerg|market|geograph|region|where/.test(query)) {
    const evidence = recentSignals.slice(0, 3);
    return {
      heading: "Observed market patterns",
      summary: [
        category ? `${category[0]} is the largest signal category with ${category[1].toLocaleString()} records (${intelligence.length ? Math.round(category[1] / intelligence.length * 100) : 0}% of this view).` : "No signal category is available in this view.",
        geography ? `${geography[0]} has the highest recorded geography volume with ${geography[1].toLocaleString()} signals.` : "Geographic activity is not mapped in the current records.",
      ].join(" "),
      evidence,
      note: "These are observed concentrations in ingested records, not a forecast of future market growth.",
    };
  }

  if (/move|brief|summari|what changed|competitor/.test(query)) {
    return {
      heading: "Key movements in this view",
      summary: recentSignals.length
        ? `The latest feed contains ${recentSignals.length.toLocaleString()} source-published records. ${competitor ? `${competitor.name} is the most active tracked competitor with ${competitor.signalCount.toLocaleString()} matching signals. ` : ""}${category ? `${category[0]} is the largest represented category.` : ""}`
        : "There are no recent source-published developments in the active feed. Broaden the date range or review the full signal set.",
      evidence: recentSignals.slice(0, 3),
      note: "Summary is assembled from current records and source metadata.",
    };
  }

  return {
    heading: "Your intelligence snapshot",
    summary: [
      `The current view contains ${intelligence.length.toLocaleString()} matching records across ${themeCounts.length.toLocaleString()} signal categories.`,
      competitor ? `${competitor.name} is the most active tracked competitor in this view.` : "",
      geography ? `${geography[0]} leads recorded geography volume.` : "",
    ].filter(Boolean).join(" "),
    evidence: recentSignals.slice(0, 2),
    note: "Ask about a tracked competitor, market trend, recent movement or risk signal.",
  };
}

export default function ExecutiveCopilot({
  intelligence,
  recentSignals,
  themeCounts,
  competitorRows,
  geographyCounts,
  onSelectCompetitor,
  onOpenExplorer,
}: Props) {
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<CopilotReply | null>(null);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const quickPrompts = [
    { label: "Key moves", fullLabel: "Summarise key moves", icon: RadioTower },
    { label: "Emerging trends", fullLabel: "Spot emerging trends", icon: TrendingUp },
    { label: "Risk watch", fullLabel: "Highlight risks", icon: ShieldAlert },
  ];

  const runPrompt = (prompt: string) => {
    setActivePrompt(prompt);
    setReply(makeReply(prompt, intelligence, recentSignals, themeCounts, competitorRows, geographyCounts));
    setQuestion(prompt);
  };

  const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question.trim()) return;
    runPrompt(question.trim());
  };

  const visibleReply = reply || makeReply(
    "Summarise key moves",
    intelligence,
    recentSignals,
    themeCounts,
    competitorRows,
    geographyCounts,
  );

  useEffect(() => {
    if (!expanded) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  const evidenceButton = (signal: IntelligenceSignal, compact = false) => (
    <button
      key={signal.id}
      type="button"
      onClick={() => {
        setExpanded(false);
        onSelectCompetitor(signal.company.name);
        onOpenExplorer();
      }}
      className={`group flex w-full items-start gap-3 rounded-xl border border-white/10 bg-white/[0.045] text-left transition hover:border-violet-300/30 hover:bg-white/[0.09] ${compact ? "px-3 py-2" : "px-3.5 py-3"}`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-300/15 text-[11px] font-black text-violet-100">{signal.company.name.slice(0, 1)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-extrabold text-white/95">{signal.company.name}</span>
          <span className="text-[8px] text-violet-200/60">{signal.source?.name || "Source not specified"}</span>
        </span>
        <span className={`mt-1 block leading-relaxed text-violet-100/75 ${compact ? "line-clamp-1 text-[8px]" : "text-[10px]"}`}>{signal.title}</span>
        {!compact && (signal.whyItMatters || signal.implication || signal.summary) && (
          <span className="mt-1.5 block text-[9px] leading-relaxed text-violet-100/55">{signal.whyItMatters || signal.implication || signal.summary}</span>
        )}
      </span>
      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-violet-200/45 transition group-hover:translate-x-0.5 group-hover:text-violet-100" />
    </button>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-haspopup="dialog"
        aria-label="Open RivalMap AI full-screen executive intelligence workspace"
        className="group relative isolate block w-full overflow-hidden rounded-[20px] border border-[#40317f] bg-[#171033] text-left text-white shadow-[0_18px_42px_rgba(48,27,109,.16)] transition hover:shadow-[0_22px_48px_rgba(48,27,109,.24)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-80" style={{
          backgroundImage: "radial-gradient(circle at 84% 4%, rgba(145,104,255,.34), transparent 34%), radial-gradient(circle at 7% 76%, rgba(40,117,255,.18), transparent 36%), linear-gradient(155deg, transparent 48%, rgba(255,255,255,.045) 100%)",
        }} />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-0 h-44 w-44 rounded-full border border-violet-300/10" />

        <div className="relative grid items-center gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[220px_minmax(0,1.15fr)_minmax(0,1fr)_205px] lg:gap-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3 lg:border-r lg:border-white/10 lg:pr-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border border-violet-200/20 bg-violet-300/15 text-violet-100">
              <BrainCircuit className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-black tracking-tight">RivalMap AI</h2>
              <p className="mt-0.5 text-[9px] font-medium text-violet-200/70">Executive intelligence co-pilot</p>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-1 text-[7px] font-extrabold uppercase tracking-[0.1em] text-emerald-200">Evidence mode <Sparkles className="h-2.5 w-2.5" /></span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="mb-1.5 flex items-center gap-1.5 text-violet-200">
              <Sparkles className="h-3 w-3" />
              <span className="text-[8px] font-black uppercase tracking-[0.16em]">Executive briefing</span>
              <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[7px] font-bold text-violet-100/75">{visibleReply.evidence.length} evidence items</span>
            </div>
            <p className="line-clamp-3 text-[10px] leading-[1.7] text-white/90">{visibleReply.summary}</p>
          </div>

          <div className="min-w-0 rounded-[14px] border border-violet-200/15 bg-[#24194a]/65 p-2.5">
            <p className="mb-2 text-[7px] font-black uppercase tracking-[0.15em] text-violet-200/70">Evidence to inspect</p>
            {visibleReply.evidence.length > 0 ? (
              <div className="space-y-2">
                {visibleReply.evidence.slice(0, 2).map((signal) => (
                  <div key={signal.id} className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[8px] font-black text-violet-100">{signal.company.name.slice(0, 1)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[8px] font-extrabold text-white/90">{signal.company.name}</span>
                      <span className="mt-0.5 block truncate text-[8px] text-violet-100/65">{signal.title}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[8px] leading-relaxed text-violet-100/60">No matching evidence records in the current view.</p>
            )}
          </div>

          <div className="flex flex-col gap-2 lg:pl-1">
            <span className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-violet-200/20 bg-white/[0.09] px-3 py-2.5 transition group-hover:bg-white/[0.14]">
              <span className="text-[9px] font-extrabold text-violet-50">Open AI workspace</span>
              <Maximize2 className="h-4 w-4 shrink-0 text-violet-100 transition group-hover:scale-110" />
            </span>
            <span className="text-[7px] leading-relaxed text-violet-200/60">Evidence-linked preview · Generative responses require a provider connection</span>
          </div>
        </div>
      </button>

      {expanded && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[3000] flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-md sm:p-4"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setExpanded(false); }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="rivalmap-ai-title"
            className="relative flex h-[min(94vh,920px)] w-full max-w-[1440px] flex-col overflow-hidden rounded-[24px] border border-violet-200/20 bg-[#100c25] text-white shadow-[0_30px_100px_rgba(0,0,0,.5)]"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-70" style={{
              backgroundImage: "radial-gradient(circle at 82% 0%, rgba(130,92,246,.26), transparent 34%), radial-gradient(circle at 5% 88%, rgba(28,110,214,.12), transparent 38%)",
            }} />
            <header className="relative flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-violet-200/20 bg-violet-300/15 text-violet-100"><BrainCircuit className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <h2 id="rivalmap-ai-title" className="font-display text-[19px] font-black tracking-tight sm:text-[22px]">RivalMap AI</h2>
                  <p className="text-[10px] text-violet-200/65">Executive intelligence workspace · evidence-linked mode</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[8px] font-extrabold uppercase tracking-[0.12em] text-emerald-200 sm:inline-flex">Workspace context loaded</span>
                <button type="button" onClick={() => setExpanded(false)} aria-label="Close RivalMap AI" className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-violet-100 transition hover:bg-white/10"><X className="h-4 w-4" /></button>
              </div>
            </header>

            <div className="relative grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_340px]">
              <main className="flex min-h-0 flex-col overflow-y-auto px-4 py-5 sm:px-7">
                <div className="mx-auto w-full max-w-[860px]">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.18em] text-violet-300">Executive briefing</p>
                      <h3 className="mt-1 text-[17px] font-extrabold sm:text-[20px]">{visibleReply.heading}</h3>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[9px] font-bold text-violet-100/70">{visibleReply.evidence.length} linked evidence items</span>
                  </div>
                  <div className="rounded-[20px] border border-violet-200/15 bg-[#21183e]/85 p-4 sm:p-5">
                    <div className="mb-2 flex items-center gap-2 text-violet-200"><Sparkles className="h-4 w-4" /><span className="text-[9px] font-black uppercase tracking-[0.14em]">Workspace analysis</span></div>
                    <p className="text-[12px] leading-[1.8] text-violet-50/90 sm:text-[13px]">{visibleReply.summary}</p>
                    {visibleReply.note && <p className="mt-4 border-t border-white/10 pt-3 text-[10px] leading-relaxed text-violet-200/60">{visibleReply.note}</p>}
                  </div>

                  <div className="mt-6">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-[12px] font-extrabold">Evidence to inspect</h3>
                      <span className="text-[9px] text-violet-200/55">Select a record to open it in Intelligence Explorer</span>
                    </div>
                    {visibleReply.evidence.length ? (
                      <div className="space-y-2">
                        {visibleReply.evidence.map((signal) => evidenceButton(signal))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-[10px] text-violet-200/60">No matching evidence records were found in the current view.</div>
                    )}
                  </div>

                  <form onSubmit={submitQuestion} className="mt-7 rounded-[18px] border border-violet-200/20 bg-white/[0.06] p-2">
                    <label htmlFor="rivalmap-ai-fullscreen-question" className="mb-2 block px-2 pt-1 text-[9px] font-extrabold uppercase tracking-[0.15em] text-violet-200/65">Ask about your competitive landscape</label>
                    <div className="flex items-center gap-2">
                      <input
                        id="rivalmap-ai-fullscreen-question"
                        autoFocus
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        placeholder="Which competitor is moving fastest? What risks need attention?"
                        className="min-w-0 flex-1 bg-transparent px-2 py-3 text-[11px] text-white outline-none placeholder:text-violet-100/35 sm:text-[12px]"
                      />
                      <button type="submit" disabled={!question.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-300 text-violet-950 transition hover:bg-violet-200 disabled:opacity-40"><Send className="h-4 w-4" /></button>
                    </div>
                  </form>
                </div>
              </main>

              <aside className="hidden min-h-0 flex-col border-l border-white/10 bg-black/10 p-5 lg:flex">
                <p className="text-[9px] font-black uppercase tracking-[0.17em] text-violet-300">Suggested investigations</p>
                <p className="mt-1 text-[10px] leading-relaxed text-violet-100/60">Choose a line of inquiry to refresh the briefing with evidence from the current workspace.</p>
                <div className="mt-4 space-y-2">
                  {quickPrompts.map(({ label, fullLabel, icon: Icon }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => runPrompt(fullLabel)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${activePrompt === fullLabel ? "border-violet-300/45 bg-violet-300/15" : "border-white/10 bg-white/[0.045] hover:border-violet-200/25 hover:bg-white/[0.08]"}`}
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-300/15 text-violet-100"><Icon className="h-4 w-4" /></span>
                      <span className="flex-1 text-[10px] font-extrabold text-violet-50">{label}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-violet-200/55" />
                    </button>
                  ))}
                </div>

                <div className="mt-6 rounded-[16px] border border-white/10 bg-white/[0.045] p-3.5">
                  <p className="text-[9px] font-black uppercase tracking-[0.14em] text-violet-300">Loaded context</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      ["Signals", intelligence.length],
                      ["Categories", themeCounts.length],
                      ["Competitors", competitorRows.length],
                      ["Markets", geographyCounts.length],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl bg-black/15 p-2.5">
                        <p className="text-[7px] font-bold uppercase tracking-wide text-violet-200/55">{label}</p>
                        <p className="mt-1 text-[19px] font-black tabular-nums text-white">{Number(value).toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-auto rounded-xl border border-amber-200/15 bg-amber-300/[0.06] p-3">
                  <p className="text-[8px] leading-relaxed text-amber-100/75">Evidence mode only. Responses summarize matching records and metadata; a connected generative model is required for true conversational AI and synthesized recommendations.</p>
                </div>
              </aside>
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}