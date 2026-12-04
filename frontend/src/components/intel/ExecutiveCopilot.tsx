"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ExternalLink,
  FileText,
  Layers3,
  Maximize2,
  MessageSquare,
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

type ChatTurn = {
  id: string;
  question: string;
  reply: CopilotReply;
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
  const signalText = (item: IntelligenceSignal) =>
    normalizeSearchText([item.type, item.category, item.pillar, item.title, item.summary, item.businessLine].filter(Boolean).join(" "));

  if (/compare|versus|\\bvs\\b/.test(query)) {
    const requested = competitorRows.filter((item) => query.includes(normalizeSearchText(item.name)));
    const compared = [...requested, ...competitorRows.filter((item) => !requested.some((requestedItem) => requestedItem.slug === item.slug))].slice(0, 2);
    const evidence = intelligence
      .filter((item) => compared.some((entry) => entry.slug === item.company.slug))
      .slice(0, 3);
    return {
      heading: "Competitor activity comparison",
      summary: compared.length
        ? compared.map((item) => item.name + ": " + item.signalCount.toLocaleString() + " matching signals in this view; period change " + (item.growthLabel || "not available") + ".").join(" ")
        : "No tracked competitor rows are available in the current dashboard view.",
      evidence,
      note: "Signal volume compares observed records only. It does not represent market share or overall competitive performance.",
    };
  }

  if (/hiring|workforce|talent|jobs|roles|headcount|employees/.test(query)) {
    const evidence = recentSignals
      .filter((item) => /hiring|workforce|talent|job|role|headcount|employee|career|recruit/.test(signalText(item)))
      .slice(0, 3);
    const workforceCategory = themeCounts.find(([name]) => /hiring|workforce|talent|job/i.test(name));
    return {
      heading: "Workforce and hiring signals",
      summary: evidence.length
        ? "Found " + evidence.length + " recent records describing hiring, roles or workforce activity in the current view. " +
          (workforceCategory ? workforceCategory[0] + " accounts for " + workforceCategory[1].toLocaleString() + " records across the loaded intelligence. " : "") +
          (geography ? geography[0] + " has the highest recorded geography volume." : "")
        : "No recent records in the current feed matched the hiring and workforce terms. This reflects the loaded records, not the full hiring activity of every competitor.",
      evidence,
      note: "Hiring signals are derived from tracked records and job-source metadata.",
    };
  }

  if (/risk|threat|regulat|compliance|pricing|exposure/.test(query)) {
    const evidence = recentSignals.filter((item) =>
      /risk|threat|regulat|compliance|pricing|lawsuit|penalty|investigation/.test(signalText(item))
    ).slice(0, 3);
    return {
      heading: "Risk and regulatory watch",
      summary: evidence.length
        ? "Found " + evidence.length + " recent records tagged or described with risk, regulatory, compliance or pricing language in the current feed. These are evidence candidates for review, not an AI risk score."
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
        category ? category[0] + " is the largest signal category with " + category[1].toLocaleString() + " records (" + (intelligence.length ? Math.round(category[1] / intelligence.length * 100) : 0) + "% of this view)." : "No signal category is available in this view.",
        geography ? geography[0] + " has the highest recorded geography volume with " + geography[1].toLocaleString() + " signals." : "Geographic activity is not mapped in the current records.",
      ].join(" "),
      evidence,
      note: "These are observed concentrations in ingested records, not a forecast of future market growth.",
    };
  }

  const matchedCompetitor = competitorRows.find((item) =>
    query.includes(normalizeSearchText(item.name))
  );
  if (matchedCompetitor) {
    const evidence = intelligence
      .filter((item) => item.company.slug === matchedCompetitor.slug)
      .slice(0, 3);
    return {
      heading: matchedCompetitor.name + " · competitive snapshot",
      summary: matchedCompetitor.name + " has " + matchedCompetitor.signalCount.toLocaleString() + " matching signals in the current view. The activity comparison is " + (matchedCompetitor.growthLabel || "not available") + " against the previous period. Review the linked records before drawing a conclusion.",
      evidence,
      note: "Signal volume measures observed activity, not market share or competitive performance.",
    };
  }

  if (/move|brief|summari|what changed|competitor/.test(query)) {
    return {
      heading: "Key movements in this view",
      summary: recentSignals.length
        ? "The latest feed contains " + recentSignals.length.toLocaleString() + " source-published records. " +
          (competitor ? competitor.name + " is the most active tracked competitor with " + competitor.signalCount.toLocaleString() + " matching signals. " : "") +
          (category ? category[0] + " is the largest represented category." : "")
        : "There are no recent source-published developments in the active feed. Broaden the date range or review the full signal set.",
      evidence: recentSignals.slice(0, 3),
      note: "Summary is assembled from current records and source metadata.",
    };
  }

  return {
    heading: "Your intelligence snapshot",
    summary: [
      "The current view contains " + intelligence.length.toLocaleString() + " matching records across " + themeCounts.length.toLocaleString() + " signal categories.",
      competitor ? competitor.name + " is the most active tracked competitor in this view." : "",
      geography ? geography[0] + " leads recorded geography volume." : "",
    ].filter(Boolean).join(" "),
    evidence: recentSignals.slice(0, 3),
    note: "Ask about a tracked competitor, market trend, recent movement, hiring signal or risk.",
  };
}

function formatSignalDate(value: string): string {
  if (!value) return "Date unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(parsed);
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
  const starterPrompt = "What are the most important competitor moves in the current view?";
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState<ChatTurn[]>(() => [{
    id: "starter",
    question: starterPrompt,
    reply: makeReply(starterPrompt, intelligence, recentSignals, themeCounts, competitorRows, geographyCounts),
  }]);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const quickPrompts = [
    { label: "Compare competitors", fullLabel: "Compare the top two tracked competitors", icon: RadioTower },
    { label: "Show hiring signals", fullLabel: "Show workforce and hiring signals", icon: TrendingUp },
    { label: "Review risk signals", fullLabel: "Highlight risks and regulatory issues", icon: ShieldAlert },
  ];

  const runPrompt = (prompt: string) => {
    const nextReply = makeReply(prompt, intelligence, recentSignals, themeCounts, competitorRows, geographyCounts);
    setActivePrompt(prompt);
    setConversation((current) => [
      ...current,
      { id: String(Date.now()) + "-" + current.length, question: prompt, reply: nextReply },
    ].slice(-6));
    setQuestion("");
  };

  const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question.trim()) return;
    runPrompt(question.trim());
  };

  const visibleTurns = conversation.slice(-3);
  const visibleReply = conversation[conversation.length - 1]?.reply || makeReply(
    starterPrompt,
    intelligence,
    recentSignals,
    themeCounts,
    competitorRows,
    geographyCounts,
  );

  useEffect(() => {
    if (expanded) return;
    const scrollContainer = chatScrollRef.current;
    if (!scrollContainer) return;

    // Keep the newest answer and its evidence in view after every submitted turn.
    const frame = window.requestAnimationFrame(() => {
      scrollContainer.scrollTo({
        top: scrollContainer.scrollHeight,
        behavior: "smooth",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [conversation, expanded]);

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
      <section aria-labelledby="rivalmap-ai-inline-title" className="relative isolate w-full overflow-hidden rounded-[22px] border border-slate-600/70 bg-[#111a28] text-slate-100 shadow-[0_22px_60px_rgba(2,8,20,.34)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-90" style={{ backgroundImage: "radial-gradient(ellipse at 96% 3%, rgba(145,104,255,.17), transparent 24%), radial-gradient(ellipse at 3% 96%, rgba(42,169,185,.12), transparent 25%), radial-gradient(ellipse at 48% 0%, rgba(231,164,91,.07), transparent 34%)" }} />
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-violet-300/10 blur-[1px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 h-64 w-64 rounded-full border border-cyan-300/10 blur-[1px]" />

        <header className="relative flex flex-wrap items-center justify-between gap-3 border-b border-slate-600/60 px-4 py-4 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-violet-300/35 bg-slate-800/90 text-violet-100 shadow-[0_0_24px_rgba(139,92,246,.12)]"><BrainCircuit className="h-5 w-5" /></span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="rivalmap-ai-inline-title" className="font-display text-[17px] font-bold tracking-tight text-white sm:text-[18px]">RivalMap AI</h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-transparent px-2.5 py-1 text-[9px] font-bold tracking-wide text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Evidence mode</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-300">Your intelligence analyst for Bureau Veritas</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden rounded-full border border-slate-500/60 bg-slate-800/45 px-3 py-2 text-[10px] font-semibold text-slate-200 sm:inline-flex">Bureau Veritas workspace</span>
            <span className="hidden rounded-full border border-slate-500/60 bg-slate-800/45 px-3 py-2 text-[10px] font-semibold text-slate-200 md:inline-flex">Current dashboard context</span>
            <button type="button" onClick={() => setExpanded(true)} aria-haspopup="dialog" className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-violet-300/45 bg-slate-800/65 px-3.5 py-2 text-[11px] font-semibold text-white transition hover:border-violet-200/80 hover:bg-slate-700/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
              Open full AI workspace <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="relative grid gap-3.5 p-3.5 sm:p-4 lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-4 lg:p-5">
          <section className="flex min-w-0 flex-col overflow-hidden rounded-[17px] border border-slate-600/65 bg-[#172334]/95 shadow-[0_12px_30px_rgba(0,0,0,.16)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-600/60 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-300/25 bg-slate-800/90 text-cyan-200"><MessageSquare className="h-4 w-4" /></span>
                <div>
                  <h3 className="text-[13px] font-semibold text-white">Ask RivalMap AI</h3>
                  <p className="mt-0.5 text-[10px] font-medium text-slate-300">Ask naturally. Answers are grounded in tracked evidence.</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-transparent px-2.5 py-1.5 text-[9px] font-semibold text-emerald-200"><CheckCircle2 className="h-3.5 w-3.5" /> Dashboard context loaded</span>
            </div>

            <div ref={chatScrollRef} className="max-h-[470px] min-h-[330px] flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5 lg:px-6" aria-live="polite" aria-relevant="additions">
              {visibleTurns.map((turn) => (
                <div key={turn.id} className="space-y-4">
                  <div className="flex justify-end">
                    <div className="max-w-[90%] rounded-2xl rounded-tr-md border border-[#7892b5]/55 bg-[#26364b] px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,.15)] sm:max-w-[84%]">
                      <div className="mb-1.5 flex items-center justify-end gap-2 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-300">You <span className="rounded-full border border-slate-400/35 px-2 py-0.5 text-[8px] text-slate-200">Question</span></div>
                      <p className="text-[13px] font-medium leading-[1.7] text-white">{turn.question}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-300/35 bg-slate-800 text-violet-100"><BrainCircuit className="h-[18px] w-[18px]" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-bold tracking-tight text-white">RivalMap AI</span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 px-2.5 py-1 text-[9px] font-semibold text-emerald-200"><CheckCircle2 className="h-3 w-3" /> Evidence-backed</span>
                      </div>
                      <h4 className="text-[15px] font-semibold leading-snug tracking-tight text-white sm:text-[16px]">{turn.reply.heading}</h4>
                      <p className="mt-2.5 max-w-[78ch] text-[13px] font-normal leading-[1.8] text-slate-200">{turn.reply.summary}</p>

                      {turn.reply.evidence.length > 0 ? (
                        <div className="mt-4 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                          {turn.reply.evidence.slice(0, 3).map((signal, index) => (
                            <button key={signal.id} type="button" onClick={() => { onSelectCompetitor(signal.company.name); onOpenExplorer(); }} className="group flex min-w-0 items-start gap-2.5 rounded-xl border border-slate-500/65 border-l-[3px] border-l-cyan-300/60 bg-[#202d3e] p-3 text-left transition hover:border-cyan-200/80 hover:bg-[#26364a]">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-300/30 bg-slate-800 text-[10px] font-bold text-violet-100">{String(index + 1).padStart(2, "0")}</span>
                              <span className="min-w-0 flex-1">
                                <span className="block line-clamp-2 text-[12px] font-semibold leading-snug text-white">{signal.title}</span>
                                <span className="mt-1.5 block line-clamp-3 text-[10px] font-medium leading-[1.6] text-slate-300">{signal.summary}</span>
                                <span className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[9px] font-semibold text-slate-300">{signal.source?.name || "Source not specified"} <span className="text-slate-500">·</span> {formatSignalDate(signal.date)}</span>
                              </span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:text-cyan-200" />
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-slate-500/70 bg-slate-800/35 px-4 py-4 text-[12px] font-medium leading-relaxed text-slate-300">No matching source records were found in the current view. Try broadening the dashboard filters or asking about another topic.</div>
                      )}

                      {turn.reply.note && <p className="mt-3 max-w-[82ch] border-l-2 border-amber-300/50 pl-3 text-[10px] font-medium leading-relaxed text-slate-300">{turn.reply.note}</p>}
                    </div>
                  </div>
                </div>
              ))}
              <div aria-hidden="true" className="h-px w-full" />
            </div>

            <div className="border-t border-slate-600/60 bg-[#121e2d] px-4 py-3.5 sm:px-5">
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                <span className="mr-1 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-300">Suggested follow-ups</span>
                {quickPrompts.map(({ label, fullLabel }) => (
                  <button key={label} type="button" onClick={() => runPrompt(fullLabel)} className={"rounded-full border px-3 py-1.5 text-[10px] font-semibold transition " + (activePrompt === fullLabel ? "border-violet-300/70 bg-slate-800 text-white" : "border-slate-500/70 bg-slate-800/45 text-slate-200 hover:border-cyan-200/70 hover:text-white")}>
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={submitQuestion} className="rounded-xl border border-slate-500/80 bg-[#0e1724] p-1.5 transition focus-within:border-cyan-200/80 focus-within:shadow-[0_0_0_3px_rgba(34,211,238,.10)]">
                <label htmlFor="rivalmap-ai-inline-question" className="sr-only">Ask RivalMap AI a follow-up question</label>
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-300/30 bg-slate-800 text-violet-100"><Sparkles className="h-4 w-4" /></span>
                  <input id="rivalmap-ai-inline-question" name="rivalmap-ai-chat-query" type="text" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-form-type="other" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a competitor, market, service line, hiring trend or risk…" className="min-w-0 flex-1 bg-transparent px-1.5 py-2.5 text-[13px] font-medium text-white outline-none placeholder:text-slate-400" />
                  <button type="submit" aria-label="Send message to RivalMap AI" disabled={!question.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-violet-300/40 bg-slate-700 text-white transition hover:border-violet-200/80 hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-4 w-4" /></button>
                </div>
              </form>
              <p className="mt-2 text-[9px] font-medium text-slate-400">Press Enter to send · Select an evidence card to inspect its source records</p>
            </div>
          </section>

          <aside className="flex min-w-0 flex-col rounded-[17px] border border-slate-600/65 bg-[#172334]/90 p-4 sm:p-4.5">
            <div className="flex items-center gap-3 text-slate-100">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-300/30 bg-slate-800 text-violet-100"><Layers3 className="h-[18px] w-[18px]" /></span>
              <div>
                <h3 className="text-[13px] font-semibold text-white">Your intelligence context</h3>
                <p className="mt-0.5 text-[10px] font-medium text-slate-300">What RivalMap is using for this answer</p>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-600/60 pt-3.5">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Workspace</p>
              <p className="mt-1.5 text-[13px] font-semibold text-white">Bureau Veritas</p>
              <p className="mt-1 text-[10px] font-medium text-slate-300">Current dashboard view</p>
            </div>

            <div className="mt-4 border-t border-slate-600/60 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Competitors</p>
                <span className="text-[10px] font-semibold text-slate-300">{competitorRows.length} tracked</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {competitorRows.slice(0, 5).map((item) => (
                  <button key={item.slug} type="button" onClick={() => runPrompt("Show me the latest signals for " + item.name)} className="rounded-full border border-slate-500/70 bg-slate-800/55 px-2.5 py-1.5 text-[10px] font-semibold text-slate-200 transition hover:border-cyan-200/70 hover:text-white">{item.name}</button>
                ))}
                {competitorRows.length === 0 && <span className="text-[11px] font-medium text-slate-300">No competitors loaded</span>}
              </div>
            </div>

            <div className="mt-4 min-h-0 flex-1 border-t border-slate-600/60 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Evidence used</p>
                <span className="text-[10px] font-semibold text-emerald-300">{visibleReply.evidence.length} linked</span>
              </div>
              <div className="mt-2.5 space-y-2.5">
                {visibleReply.evidence.slice(0, 3).map((signal) => (
                  <button key={signal.id} type="button" onClick={() => { onSelectCompetitor(signal.company.name); onOpenExplorer(); }} className="group w-full rounded-xl border border-slate-500/55 border-l-2 border-l-cyan-300/50 bg-[#202d3e] p-3 text-left transition hover:border-cyan-200/70 hover:bg-[#26364a]">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-slate-100">{signal.source?.name || "Source not specified"}</span>
                      <span className="text-[9px] font-semibold text-emerald-200">{formatSignalDate(signal.date)}</span>
                    </span>
                    <span className="mt-1.5 block line-clamp-2 text-[11px] font-medium leading-relaxed text-slate-200">{signal.title}</span>
                    <span className="mt-2 flex items-center justify-between gap-2 text-[10px] font-medium text-slate-300"><span>{signal.company.name}</span><ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:text-cyan-200" /></span>
                  </button>
                ))}
                {visibleReply.evidence.length === 0 && <p className="rounded-xl border border-dashed border-slate-500/70 px-3 py-4 text-[11px] font-medium leading-relaxed text-slate-300">Evidence links will appear here when records match your question.</p>}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-amber-300/25 bg-transparent p-3">
              <p className="text-[10px] font-medium leading-[1.65] text-slate-300">Evidence mode · Answers summarize matching records and source metadata. Generated analysis requires a connected model provider.</p>
            </div>
          </aside>
        </div>

        <footer className="relative flex flex-wrap items-center justify-between gap-3 border-t border-slate-600/60 bg-[#0f1825] px-4 py-3 sm:px-5 lg:px-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {[
              ["Records in view", intelligence.length],
              ["Categories", themeCounts.length],
              ["Competitors", competitorRows.length],
              ["Markets", geographyCounts.length],
            ].map(([label, value]) => (
              <span key={label} className="inline-flex items-center gap-2 text-[10px] font-medium text-slate-300"><strong className="text-[12px] font-bold tabular-nums text-white">{Number(value).toLocaleString()}</strong> {label}</span>
            ))}
          </div>
          <span className="inline-flex items-center gap-2 text-[9px] font-medium text-slate-400"><FileText className="h-3.5 w-3.5" /> Evidence-led answers <span>·</span> Source-grounded <span>·</span> Context-aware</span>
        </footer>
      </section>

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
                        name="rivalmap-ai-fullscreen-query"
                        type="text"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        data-form-type="other"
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