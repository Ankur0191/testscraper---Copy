"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Compass,
  Lightbulb,
  LoaderCircle,
  RadioTower,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  WandSparkles,
} from "lucide-react";
import type { IntelligenceSignal } from "@/lib/types";
import { normalizeSearchText, normalizeSignalType } from "@/lib/intelligence/normalization";

type CompetitorEntry = {
  slug: string;
  name: string;
  signalCount: number;
  growthLabel?: string;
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
  onSelectSignal: (signal: string) => void;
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
  onSelectSignal,
  onSelectCompetitor,
  onOpenExplorer,
}: Props) {
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<CopilotReply | null>(null);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);

  const quickPrompts = useMemo(() => [
    { label: "Summarise key moves", icon: RadioTower },
    { label: "Spot emerging trends", icon: TrendingUp },
    { label: "Highlight risks", icon: ShieldAlert },
  ], []);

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

  return (
    <aside className="relative isolate flex h-full min-h-[500px] flex-col overflow-hidden rounded-[25px] border border-[#45308f] bg-[#171033] text-white shadow-[0_20px_55px_rgba(48,27,109,.24)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-80" style={{
        backgroundImage: "radial-gradient(circle at 80% 3%, rgba(145,104,255,.38), transparent 34%), radial-gradient(circle at 8% 75%, rgba(40,117,255,.18), transparent 36%), linear-gradient(155deg, transparent 48%, rgba(255,255,255,.045) 100%)",
      }} />
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 top-32 h-48 w-48 rounded-full border border-violet-300/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-9 top-40 h-32 w-32 rounded-full border border-violet-300/10" />

      <div className="relative flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-violet-200/20 bg-violet-300/15 text-violet-100 shadow-[0_0_26px_rgba(139,92,246,.18)]">
            <BrainCircuit className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[16px] font-black tracking-tight">RivalMap AI</h2>
            <p className="text-[9px] font-medium text-violet-200/70">Executive intelligence co-pilot</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-1 text-[8px] font-extrabold uppercase tracking-[0.12em] text-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Evidence mode
        </span>
      </div>

      <div className="relative flex flex-1 flex-col gap-4 px-4 py-4">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-violet-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span className="text-[9px] font-black uppercase tracking-[0.17em]">Your intelligence briefing</span>
          </div>
          <p className="text-[12px] leading-relaxed text-white/85">
            Ask about your competitive landscape. RivalMap surfaces the evidence already present in your workspace.
          </p>
        </div>

        <div className="space-y-2">
          {quickPrompts.map(({ label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => runPrompt(label)}
              className={`group flex w-full items-center gap-3 rounded-[14px] border px-3 py-3 text-left transition ${activePrompt === label ? "border-violet-300/50 bg-violet-300/15" : "border-white/10 bg-white/[0.075] hover:border-violet-200/35 hover:bg-white/[0.12]"}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-300/15 text-violet-100"><Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1 text-[10px] font-extrabold text-white/90">{label}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-violet-200/65 transition group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>

        {reply ? (
          <div className="rounded-[16px] border border-violet-200/20 bg-[#24194a]/85 p-3.5 shadow-inner shadow-black/10">
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-300/15 text-violet-100"><WandSparkles className="h-3.5 w-3.5" /></span>
              <p className="text-[10px] font-extrabold text-white">{reply.heading}</p>
            </div>
            <p className="text-[10px] leading-[1.65] text-violet-100/85">{reply.summary}</p>
            {reply.evidence.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                {reply.evidence.map((signal) => (
                  <button
                    key={signal.id}
                    type="button"
                    onClick={() => { onSelectCompetitor(signal.company.name); onOpenExplorer(); }}
                    className="block w-full text-left text-[9px] leading-relaxed text-white/85 transition hover:text-white"
                  >
                    <span className="mr-1.5 text-violet-200">↗</span>
                    <span className="font-bold">{signal.company.name}:</span> {signal.title}
                  </button>
                ))}
              </div>
            )}
            {reply.note && <p className="mt-3 border-t border-white/10 pt-2 text-[8px] leading-relaxed text-violet-200/65">{reply.note}</p>}
          </div>
        ) : (
          <div className="rounded-[16px] border border-violet-200/15 bg-white/[0.055] p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200"><CheckCircle2 className="h-4 w-4" /></span>
              <div>
                <p className="text-[10px] font-extrabold text-white">Workspace context ready</p>
                <p className="mt-0.5 text-[8px] text-violet-200/70">{intelligence.length.toLocaleString()} signals · {themeCounts.length} categories · {geographyCounts.length} geographies</p>
              </div>
            </div>
            <p className="mt-3 text-[9px] leading-relaxed text-violet-100/75">
              Start with a briefing, then open any cited record to inspect its source context.
            </p>
          </div>
        )}

        <form onSubmit={submitQuestion} className="mt-auto">
          <label className="mb-1.5 block text-[8px] font-bold uppercase tracking-[0.14em] text-violet-200/65" htmlFor="rivalmap-copilot-question">Ask about this market</label>
          <div className="flex items-center gap-2 rounded-[14px] border border-white/15 bg-white/10 p-1.5 backdrop-blur-sm focus-within:border-violet-200/60">
            <input
              id="rivalmap-copilot-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about a competitor, trend or risk…"
              className="min-w-0 flex-1 bg-transparent px-2 text-[10px] text-white outline-none placeholder:text-violet-100/45"
            />
            <button type="submit" aria-label="Run evidence query" disabled={!question.trim()} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-violet-800 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-40">
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>

      <div className="relative border-t border-white/10 bg-black/10 px-4 py-2.5">
        <p className="flex items-start gap-1.5 text-[8px] leading-relaxed text-violet-200/65">
          <Lightbulb className="mt-px h-3 w-3 shrink-0" />
          Evidence-linked preview. Generative AI responses require a model connection for this workspace.
        </p>
      </div>
    </aside>
  );
}
