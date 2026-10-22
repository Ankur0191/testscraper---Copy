"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IntelligenceSignal } from "@/lib/types";
import { ChevronDown, ExternalLink, MessageSquare, Send, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import CompanyLogo from "@/components/ui/CompanyLogo";
import { COMPETITOR_SLUG_MAP } from "@/data/mockCompetitors";

const SIGNAL_THEMES: Record<string, { accent: string; wash: string; text: string }> = {
  "M&A":           { accent: "bg-[#9E58FF]", wash: "bg-[#9E58FF]/[0.02] group-hover:bg-[#9E58FF]/[0.05]", text: "text-[#9E58FF]" },
  "Financial":     { accent: "bg-[#4BCBEB]", wash: "bg-[#4BCBEB]/[0.02] group-hover:bg-[#4BCBEB]/[0.05]", text: "text-[#4BCBEB]" },
  "Leadership":    { accent: "bg-[#1BCFB4]", wash: "bg-[#1BCFB4]/[0.02] group-hover:bg-[#1BCFB4]/[0.05]", text: "text-[#1BCFB4]" },
  "Pricing":       { accent: "bg-[#FE9496]", wash: "bg-[#FE9496]/[0.02] group-hover:bg-[#FE9496]/[0.05]", text: "text-[#FE9496]" },
  "Product":       { accent: "bg-[#A05AFF]", wash: "bg-[#A05AFF]/[0.02] group-hover:bg-[#A05AFF]/[0.05]", text: "text-[#A05AFF]" },
  "Hiring":        { accent: "bg-[#1BCFB4]", wash: "bg-[#1BCFB4]/[0.02] group-hover:bg-[#1BCFB4]/[0.05]", text: "text-[#1BCFB4]" },
  "Expansion":     { accent: "bg-[#9E58FF]", wash: "bg-[#9E58FF]/[0.02] group-hover:bg-[#9E58FF]/[0.05]", text: "text-[#9E58FF]" },
  "Regulation":    { accent: "bg-[#FE9496]", wash: "bg-[#FE9496]/[0.02] group-hover:bg-[#FE9496]/[0.05]", text: "text-[#FE9496]" },
  "Sustainability":{ accent: "bg-[#A05AFF]", wash: "bg-[#A05AFF]/[0.02] group-hover:bg-[#A05AFF]/[0.05]", text: "text-[#A05AFF]" },
  "Contract":      { accent: "bg-[#4BCBEB]", wash: "bg-[#4BCBEB]/[0.02] group-hover:bg-[#4BCBEB]/[0.05]", text: "text-[#4BCBEB]" },
  "Partnership":   { accent: "bg-[#1BCFB4]", wash: "bg-[#1BCFB4]/[0.02] group-hover:bg-[#1BCFB4]/[0.05]", text: "text-[#1BCFB4]" },
};

const FALLBACK_THEME = { accent: "bg-gray-400", wash: "bg-gray-50 group-hover:bg-gray-100", text: "text-gray-500" };

export default function IntelligenceItem({ item }: { item: IntelligenceSignal }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDiscussionOpen, setIsDiscussionOpen] = useState(false);
  const [discussionNote, setDiscussionNote] = useState("");
  const [actionFeedback, setActionFeedback] = useState("");
  const theme = SIGNAL_THEMES[item.type] || FALLBACK_THEME;

  const buildShareText = () => {
    const profileUrl = typeof window !== "undefined"
      ? `${window.location.origin}/competitors/${item.company.slug}`
      : `/competitors/${item.company.slug}`;
    return [
      `${item.company.name} · ${item.type}`,
      item.title,
      item.summary,
      item.whyItMatters ? `Why it matters: ${item.whyItMatters}` : "",
      `Published: ${item.date}`,
      `RivalMap: ${profileUrl}`,
      item.source?.url ? `Source: ${item.source.url}` : "",
    ].filter(Boolean).join("\n\n");
  };

  const handleSend = async () => {
    const shareData = {
      title: `${item.company.name}: ${item.title}`,
      text: [item.summary, item.whyItMatters].filter(Boolean).join("\n\n"),
      url: `${window.location.origin}/competitors/${item.company.slug}`,
    };
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(shareData);
        setActionFeedback("Share sheet opened.");
        return;
      }
      await navigator.clipboard.writeText(buildShareText());
      setActionFeedback("Brief copied. Paste it into your message.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(buildShareText());
        setActionFeedback("Brief copied. Paste it into your message.");
      } catch {
        setActionFeedback("Sharing isn’t available in this browser. Use the source or company profile link above.");
      }
    }
  };

  const handleCopyDiscussion = async () => {
    const note = discussionNote.trim();
    const text = [buildShareText(), note ? `Discussion note: ${note}` : ""].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setActionFeedback("Discussion brief copied to clipboard.");
    } catch {
      setActionFeedback("Clipboard access was blocked. You can select and copy the brief text.");
    }
  };

  // Derive slug-safe pillar for URL
  const pillarSlug = item.pillar.toLowerCase().replace(/[^a-z0-9]/g, "-");

  const compData = COMPETITOR_SLUG_MAP.get(item.company.slug);
  const domain = 'domain' in (compData ?? {}) ? (compData as any).domain : undefined;
  const logoUrl = 'logo_url' in (compData ?? {}) ? (compData as any).logo_url : undefined;

  return (
    <div className={cn(
      "group relative flex flex-col overflow-hidden rounded-xl border transition-all duration-200",
      isExpanded
        ? "my-1 border-violet-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.07)] z-10"
        : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-[0_4px_14px_rgba(15,23,42,0.045)] z-0"
    )}>
      {/* Background Wash */}
      <div className={cn(
        "absolute inset-0 pointer-events-none transition-colors duration-200",
        isExpanded ? "" : "",
        theme.wash
      )} />

      {/* Left Vertical Accent */}
      <div className={cn(
        "absolute left-0 top-0 bottom-0 w-1 transition-all duration-200",
        isExpanded ? "rounded-l-lg opacity-100" : "opacity-50 group-hover:opacity-100",
        theme.accent
      )} />

      {/* Main Row Content — compact hierarchy, color-coded metadata, scannable title */}
      <div
        className="relative grid grid-cols-1 gap-3 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_150px] md:items-center md:gap-5 cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <CompanyLogo
              name={item.company.name}
              domain={domain}
              logoUrl={logoUrl}
              size={24}
              compact
              className="shrink-0"
            />
            <span className="text-[12px] font-extrabold tracking-tight text-slate-900">
              {item.company.name}
            </span>
            <span className={cn("inline-flex items-center rounded-md px-2 py-1 text-[9px] font-black uppercase tracking-[0.11em] ring-1 ring-inset ring-current/10", theme.text, theme.wash)}>
              {item.type}
            </span>
            {item.source?.name && (
              <span className="hidden items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[9px] font-bold text-slate-500 sm:inline-flex">
                {item.source.name}
              </span>
            )}
          </div>
          <h3 className="mb-1 text-[14px] font-extrabold leading-snug tracking-[-0.01em] text-slate-900 transition-colors group-hover:text-slate-950 sm:text-[15px]">
            {item.title}
          </h3>
          {item.summary && (
            <p className="max-w-4xl pr-2 text-[12px] font-medium leading-[1.65] text-slate-500 line-clamp-2 md:line-clamp-1">
              {item.summary}
            </p>
          )}
        </div>

        {/* Date, geography and an obvious detail affordance */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2 md:flex-col md:items-end md:justify-center md:border-0 md:pt-0">
          <div className="text-right">
            <div className="text-[10px] font-extrabold text-slate-700">{item.date}</div>
            {item.geography && <div className="mt-1 text-[9px] font-semibold text-slate-400">{item.geography}</div>}
          </div>
          <button type="button" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-slate-600 transition-all hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 group-hover:border-violet-200">
            {isExpanded ? "Close" : "Details"}
            <ChevronDown className={cn("h-3 w-3 transition-transform duration-300", isExpanded && "rotate-180")} />
          </button>
        </div>
      </div>

      {/* Expanded Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden relative z-10"
          >
            <div className="px-6 pb-5 pt-2">
              <div className="max-w-3xl">
                {item.whyItMatters && (
                  <>
                    <div className="mb-4 rounded-xl border border-amber-100 bg-amber-50/70 p-4">
                      <h4 className="mb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-amber-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Why it matters
                      </h4>
                      <p className="text-[12px] font-semibold leading-6 text-slate-700">
                        {item.whyItMatters}
                      </p>
                    </div>
                  </>
                )}

                {item.implication && (
                  <p className="text-[12px] font-semibold text-gray-600 mb-4 italic">
                    Implication: {item.implication}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] font-semibold text-gray-500 mb-6">
                  {item.source && <div><span className="text-gray-400">Source:</span> {item.source.name}</div>}
                  {item.businessLine && <div><span className="text-gray-400">Business Line:</span> {item.businessLine}</div>}
                  {item.geography && <div><span className="text-gray-400">Geography:</span> {item.geography}</div>}
                  {item.pillar && <div><span className="text-gray-400">Pillar:</span> {item.pillar}</div>}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/competitors/${item.company.slug}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 rounded-md text-[12px] font-bold text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm"
                  >
                    <Building2 className="w-3.5 h-3.5 text-[#A05AFF]" />
                    Open {item.company.name} Intelligence →
                  </Link>
                  <Link
                    href={`/competitors/${item.company.slug}?pillar=${pillarSlug}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 rounded-md text-[12px] font-bold text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                    Explore {item.type}
                  </Link>

                  <div className="flex-1 min-w-[20px]" />

                  <button
                    type="button"
                    onClick={() => { setIsDiscussionOpen((open) => !open); setActionFeedback(""); }}
                    aria-expanded={isDiscussionOpen}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-md transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {isDiscussionOpen ? "Close discussion" : "Discuss"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-md transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send / Share
                  </button>
                </div>

                {isDiscussionOpen && (
                  <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50/50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="text-[12px] font-extrabold text-slate-900">Discussion brief</h4>
                        <p className="mt-0.5 text-[11px] text-slate-500">Add a question or a takeaway, then copy the full intelligence context to discuss with your team.</p>
                      </div>
                      <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-violet-600">Draft only</span>
                    </div>
                    <textarea
                      value={discussionNote}
                      onChange={(event) => setDiscussionNote(event.target.value)}
                      placeholder="What should the team investigate or decide next?"
                      rows={3}
                      className="mt-3 w-full resize-y rounded-lg border border-violet-100 bg-white px-3 py-2 text-[12px] text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[10px] text-slate-500">Includes title, summary, date, source and profile link.</p>
                      <button type="button" onClick={() => void handleCopyDiscussion()} className="rounded-lg bg-violet-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-violet-700">
                        Copy discussion brief
                      </button>
                    </div>
                  </div>
                )}
                {actionFeedback && <p role="status" className="mt-3 text-[11px] font-semibold text-emerald-700">{actionFeedback}</p>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
