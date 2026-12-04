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
import { sendRivalMapChat, type RivalMapCitation } from "@/lib/ai/rivalmap-ai";

type CompetitorEntry = {
  id: string;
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
  evidence: RivalMapCitation[];
  mode: "evidence" | "general" | "mixed";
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
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState<ChatTurn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const turnCounterRef = useRef(0);

  const quickPrompts = [
    { label: "Compare competitors", fullLabel: "Compare the top two tracked competitors", icon: RadioTower },
    { label: "Show hiring signals", fullLabel: "Show workforce and hiring signals", icon: TrendingUp },
    { label: "Review risk signals", fullLabel: "Highlight risks and regulatory issues", icon: ShieldAlert },
  ];

  const runPrompt = async (prompt: string) => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || isSending) return;

    turnCounterRef.current += 1;
    const turnId = String(turnCounterRef.current);
    const query = normalizeSearchText(cleanPrompt);
    const selectedCompetitorIds = competitorRows
      .filter((entry) => entry.id && query.includes(normalizeSearchText(entry.name)))
      .map((entry) => entry.id);

    setActivePrompt(cleanPrompt);
    setQuestion("");
    setIsSending(true);
    setConversation((current) => [
      ...current,
      {
        id: turnId,
        question: cleanPrompt,
        reply: {
          heading: "Searching RivalMap intelligence",
          summary: "Retrieving workspace evidence across the 12 intelligence pillars and preparing the analysis.",
          evidence: [],
          mode: "general" as const,
        },
      },
    ].slice(-6));

    try {
      const result = await sendRivalMapChat({
        message: cleanPrompt,
        conversation_id: conversationId,
        competitor_ids: selectedCompetitorIds,
      });
      setConversationId(result.conversation_id);
      const reply: CopilotReply = {
        heading: result.answer_mode === "general"
          ? "General context"
          : result.answer_mode === "mixed"
            ? "RivalMap evidence and general context"
            : "RivalMap intelligence analysis",
        summary: result.answer,
        evidence: result.citations || [],
        mode: result.answer_mode,
        note: result.answer_mode === "general"
          ? "No supporting RivalMap passages were retrieved. Competitor-specific facts are not inferred from missing records."
          : "Source cards below preserve the retrieved record, pillar, and citation reference.",
      };
      setConversation((current) => current.map((turn) =>
        turn.id === turnId ? { ...turn, reply } : turn
      ));
    } catch (error) {
      const reply: CopilotReply = {
        heading: "RivalMap AI could not complete this request",
        summary: error instanceof Error ? error.message : "An unexpected error occurred while contacting RivalMap AI.",
        evidence: [],
        mode: "general",
        note: "No placeholder or locally generated competitor answer was substituted.",
      };
      setConversation((current) => current.map((turn) =>
        turn.id === turnId ? { ...turn, reply } : turn
      ));
    } finally {
      setIsSending(false);
    }
  };

  const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question.trim() || isSending) return;
    void runPrompt(question.trim());
  };

  const visibleTurns = conversation.slice(-3);
  const emptyReply: CopilotReply = {
    heading: "Your intelligence briefing starts here",
    summary: "Ask about a tracked competitor, a market shift, financial performance, M&A activity, governance, hiring, technology, commercial opportunities, or emerging risks. RivalMap AI will search the indexed workspace and cite the records it uses.",
    evidence: [],
    mode: "general",
    note: "The dashboard currently shows " + recentSignals.length.toLocaleString() + " recent records; retrieval searches the full indexed workspace corpus. General industry context is separated when RivalMap evidence is unavailable.",
  };
  const visibleReply = conversation[conversation.length - 1]?.reply || emptyReply;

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

  const evidenceButton = (citation: RivalMapCitation, compact = false) => {
    const competitor = competitorRows.find((item) => item.id === citation.competitor_id);
    return (
      <div
        key={citation.citation + "-" + (citation.source_record_id || citation.source_table || "source")}
        className={`group flex w-full items-start gap-3 rounded-xl border border-white/10 bg-white/[0.045] text-left transition hover:border-violet-300/30 hover:bg-white/[0.09] ${compact ? "px-3 py-2" : "px-3.5 py-3"}`}
      >
        <button
          type="button"
          onClick={() => {
            if (competitor) onSelectCompetitor(competitor.name);
            onOpenExplorer();
          }}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-300/15 text-[10px] font-black text-violet-100">{citation.citation}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold text-white/95">{citation.source_name || citation.source_table || "RivalMap source"}</span>
              <span className="text-[8px] text-violet-200/60">{citation.published_at ? formatSignalDate(citation.published_at) : "Date not verified"}</span>
            </span>
            <span className={`mt-1 block leading-relaxed text-violet-100/90 ${compact ? "line-clamp-1 text-[9px]" : "text-[11px]"}`}>{citation.title || "Untitled source record"}</span>
            {!compact && <span className="mt-1.5 block text-[9px] leading-relaxed text-violet-100/60">{citation.excerpt}</span>}
            <span className="mt-1.5 block text-[8px] font-semibold text-violet-200/55">{(citation.pillar_slugs || []).slice(0, 3).join(" · ") || "Pillar not assigned"}</span>
          </span>
        </button>
        {citation.url && (
          <a
            href={citation.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open source for ${citation.title || "RivalMap evidence"}`}
            className="mt-1 shrink-0 text-violet-200/55 transition hover:text-violet-100"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </div>
    );
  };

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
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-transparent px-2.5 py-1 text-[9px] font-bold tracking-wide text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Executive Copilot</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-300">Your intelligence analyst for Bureau Veritas</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden rounded-full border border-slate-500/60 bg-slate-800/45 px-3 py-2 text-[10px] font-semibold text-slate-200 sm:inline-flex">Bureau Veritas workspace</span>
            <span className="hidden rounded-full border border-slate-500/60 bg-slate-800/45 px-3 py-2 text-[10px] font-semibold text-slate-200 md:inline-flex">12 intelligence pillars</span>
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
                  <p className="mt-0.5 text-[10px] font-medium text-slate-300">Ask naturally across all 12 intelligence pillars.</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-transparent px-2.5 py-1.5 text-[9px] font-semibold text-emerald-200"><CheckCircle2 className="h-3.5 w-3.5" /> Workspace-scoped retrieval</span>
            </div>

            <div ref={chatScrollRef} className="max-h-[470px] min-h-[330px] flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5 lg:px-6" aria-live="polite" aria-relevant="additions">
              {visibleTurns.length === 0 && (
                <div className="flex items-start gap-3 rounded-2xl border border-violet-200/15 bg-white/[0.035] p-4 sm:p-5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-300/35 bg-slate-800 text-violet-100"><BrainCircuit className="h-[18px] w-[18px]" /></span>
                  <div>
                    <h4 className="text-[13px] font-bold text-white">{emptyReply.heading}</h4>
                    <p className="mt-2 max-w-[76ch] text-[11px] leading-[1.75] text-slate-200">{emptyReply.summary}</p>
                    <p className="mt-2 text-[9px] leading-relaxed text-violet-200/60">{emptyReply.note}</p>
                  </div>
                </div>
              )}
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
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 px-2.5 py-1 text-[9px] font-semibold text-emerald-200"><CheckCircle2 className="h-3 w-3" />{turn.reply.mode === "general" ? "General context" : turn.reply.mode === "mixed" ? "Evidence + context" : "Evidence-backed"}</span>
                      </div>
                      <h4 className="text-[15px] font-semibold leading-snug tracking-tight text-white sm:text-[16px]">{turn.reply.heading}</h4>
                      <p className="mt-2.5 max-w-[78ch] text-[13px] font-normal leading-[1.8] text-slate-200">{turn.reply.summary}</p>

                      {turn.reply.evidence.length > 0 ? (
                        <div className="mt-4 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                          {turn.reply.evidence.slice(0, 3).map((citation) => evidenceButton(citation))}
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-slate-500/70 bg-slate-800/35 px-4 py-4 text-[12px] font-medium leading-relaxed text-slate-300">
                          {turn.reply.mode === "general"
                            ? "No matching RivalMap evidence is attached to this response. The assistant will not invent competitor-specific developments."
                            : "Retrieval did not return a source passage for this response."}
                        </div>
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
                  <button key={label} type="button" onClick={() => void runPrompt(fullLabel)} disabled={isSending} className={"rounded-full border px-3 py-1.5 text-[10px] font-semibold transition " + (activePrompt === fullLabel ? "border-violet-300/70 bg-slate-800 text-white" : "border-slate-500/70 bg-slate-800/45 text-slate-200 hover:border-cyan-200/70 hover:text-white")}>
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={submitQuestion} className="rounded-xl border border-slate-500/80 bg-[#0e1724] p-1.5 transition focus-within:border-cyan-200/80 focus-within:shadow-[0_0_0_3px_rgba(34,211,238,.10)]">
                <label htmlFor="rivalmap-ai-inline-question" className="sr-only">Ask RivalMap AI a follow-up question</label>
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-300/30 bg-slate-800 text-violet-100"><Sparkles className="h-4 w-4" /></span>
                  <input id="rivalmap-ai-inline-question" name="rivalmap-ai-chat-query" type="text" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-form-type="other" value={question} disabled={isSending} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a competitor, market, service line, hiring trend or risk…" className="min-w-0 flex-1 bg-transparent px-1.5 py-2.5 text-[13px] font-medium text-white outline-none placeholder:text-slate-400" />
                  <button type="submit" aria-label="Send message to RivalMap AI" disabled={!question.trim() || isSending} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-violet-300/40 bg-slate-700 text-white transition hover:border-violet-200/80 hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-4 w-4" /></button>
                </div>
              </form>
              <p className="mt-2 text-[9px] font-medium text-slate-400">{isSending ? "RivalMap AI is searching and analysing evidence…" : "Press Enter to send · Citation cards retain the source record and original URL"}</p>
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
              <p className="mt-1 text-[10px] font-medium text-slate-300">Current workspace · all 12 pillars</p>
            </div>

            <div className="mt-4 border-t border-slate-600/60 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Competitors</p>
                <span className="text-[10px] font-semibold text-slate-300">{competitorRows.length} tracked</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {competitorRows.slice(0, 5).map((item) => (
                  <button key={item.slug} type="button" onClick={() => void runPrompt("Show me the latest signals for " + item.name)} disabled={isSending} className="rounded-full border border-slate-500/70 bg-slate-800/55 px-2.5 py-1.5 text-[10px] font-semibold text-slate-200 transition hover:border-cyan-200/70 hover:text-white">{item.name}</button>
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
                {visibleReply.evidence.slice(0, 3).map((citation) => evidenceButton(citation, true))}
                {visibleReply.evidence.length === 0 && <p className="rounded-xl border border-dashed border-slate-500/70 px-3 py-4 text-[11px] font-medium leading-relaxed text-slate-300">Evidence links will appear here when records match your question.</p>}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-amber-300/25 bg-transparent p-3">
              <p className="text-[10px] font-medium leading-[1.65] text-slate-300">RivalMap AI retrieves workspace records, cites the source passages it uses, and labels general industry context separately. Missing evidence is never treated as proof that an event did not happen.</p>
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
                <span className="hidden rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[8px] font-extrabold uppercase tracking-[0.12em] text-emerald-200 sm:inline-flex">Workspace isolation enforced</span>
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
                        {visibleReply.evidence.map((citation) => evidenceButton(citation))}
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
                        disabled={isSending}
                        onChange={(event) => setQuestion(event.target.value)}
                        placeholder="Which competitor is moving fastest? What risks need attention?"
                        className="min-w-0 flex-1 bg-transparent px-2 py-3 text-[11px] text-white outline-none placeholder:text-violet-100/35 sm:text-[12px]"
                      />
                      <button type="submit" disabled={!question.trim() || isSending} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-300 text-violet-950 transition hover:bg-violet-200 disabled:opacity-40"><Send className="h-4 w-4" /></button>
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
                      onClick={() => void runPrompt(fullLabel)}
                      disabled={isSending}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${activePrompt === fullLabel ? "border-violet-300/45 bg-violet-300/15" : "border-white/10 bg-white/[0.045] hover:border-violet-200/25 hover:bg-white/[0.08]"}`}
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-300/15 text-violet-100"><Icon className="h-4 w-4" /></span>
                      <span className="flex-1 text-[10px] font-extrabold text-violet-50">{label}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-violet-200/55" />
                    </button>
                  ))}
                </div>

                <div className="mt-6 rounded-[16px] border border-white/10 bg-white/[0.045] p-3.5">
                  <p className="text-[9px] font-black uppercase tracking-[0.14em] text-violet-300">Dashboard snapshot</p>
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
                  <p className="text-[8px] leading-relaxed text-amber-100/75">Answers come from the authenticated RivalMap AI service. Source-backed claims carry citations; general context is identified separately.</p>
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