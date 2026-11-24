"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Lightbulb,
  RadioTower,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  WandSparkles,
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

  const quickPrompts = [
    { label: "Key moves", fullLabel: "Summarise key moves", icon: RadioTower },
    { label: "Emerging trends", fullLabel: "Spot emerging trends", icon: TrendingUp },
    { label: "Risks", fullLabel: "Highlight risks", icon: ShieldAlert },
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

  return (
    <aside className="relative isolate flex h-full min-h-[350px] flex-col overflow-hidden rounded-[20px] border border-[#40317f] bg-[#171033] text-white shadow-[0_18px_42px_rgba(48,27,109,.20)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-80" style={{
        backgroundImage: "radial-gradient(circle at 84% 4%, rgba(145,104,255,.34), transparent 34%), radial-gradient(circle at 7% 76%, rgba(40,117,255,.18), transparent 36%), linear-gradient(155deg, transparent 48%, rgba(255,255,255,.045) 100%)",
      }} />
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-24 h-36 w-36 rounded-full border border-violet-300/10" />
      <div className="relative flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] border border-violet-200/20 bg-violet-300/15 text-violet-100">
            <BrainCircuit className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-black tracking-tight">RivalMap AI</h2>
            <p className="text-[8px] font-medium text-violet-200/70">Executive intelligence</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-1 text-[7px] font-extrabold uppercase tracking-[0.1em] text-emerald-200">Evidence mode</span>
      </div>

      <div className="relative flex flex-1 flex-col gap-3 px-3.5 py-3">
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-violet-200">
            <Sparkles className="h-3 w-3" />
            <span className="text-[8px] font-black uppercase tracking-[0.16em]">Executive briefing</span>
            <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[7px] font-bold text-violet-100/75">{visibleReply.evidence.length} evidence items</span>
          </div>
          <p className="text-[10px] leading-[1.6] text-white/90">{visibleReply.summary}</p>
        </div>

        {visibleReply.evidence.length > 0 && (
          <div className="rounded-[13px] border border-violet-200/15 bg-[#24194a]/75 p-2.5">
            <p className="mb-2 text-[7px] font-black uppercase tracking-[0.15em] text-violet-200/70">Evidence to inspect</p>
            <div className="space-y-1.5">
              {visibleReply.evidence.slice(0, 2).map((signal) => (
                <button
                  key={signal.id}
                  type="button"
                  onClick={() => { onSelectCompetitor(signal.company.name); onOpenExplorer(); }}
                  className="group flex w-full items-start gap-2 text-left"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/10 text-[8px] font-black text-violet-100">{signal.company.name.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[8px] font-extrabold text-white/90 group-hover:text-violet-100">{signal.company.name}</span>
                    <span className="mt-0.5 block line-clamp-1 text-[8px] leading-relaxed text-violet-100/65">{signal.title}</span>
                  </span>
                  <ArrowRight className="mt-1 h-3 w-3 shrink-0 text-violet-200/55 transition group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto">
          <div className="grid grid-cols-3 gap-1.5">
            {quickPrompts.map(({ label, fullLabel, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => runPrompt(fullLabel)}
                className={`flex min-h-[48px] flex-col items-start justify-center gap-1 rounded-[11px] border px-2 py-2 text-left transition ${activePrompt === fullLabel ? "border-violet-300/50 bg-violet-300/15" : "border-white/10 bg-white/[0.075] hover:border-violet-200/35 hover:bg-white/[0.12]"}`}
              >
                <Icon className="h-3.5 w-3.5 text-violet-200" />
                <span className="text-[7px] font-extrabold leading-tight text-white/90">{label}</span>
              </button>
            ))}
          </div>
          <form onSubmit={submitQuestion} className="mt-2.5">
            <div className="flex items-center gap-2 rounded-[12px] border border-white/15 bg-white/10 p-1.5 backdrop-blur-sm focus-within:border-violet-200/60">
              <Sparkles className="ml-1 h-3.5 w-3.5 shrink-0 text-violet-200/75" />
              <input
                id="rivalmap-copilot-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask about a competitor, trend or risk…"
                className="min-w-0 flex-1 bg-transparent px-1 text-[8px] text-white outline-none placeholder:text-violet-100/45"
              />
              <button type="submit" aria-label="Run evidence query" disabled={!question.trim()} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-violet-800 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-40">
                <Send className="h-3 w-3" />
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-black/10 px-3.5 py-2">
        <p className="flex items-start gap-1.5 text-[7px] leading-relaxed text-violet-200/65">
          <Lightbulb className="mt-px h-2.5 w-2.5 shrink-0" />
          Evidence-linked preview. Generative model responses require a provider connection.
        </p>
      </div>
    </aside>
  );
}
}
