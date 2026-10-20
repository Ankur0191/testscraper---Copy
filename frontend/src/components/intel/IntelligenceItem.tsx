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
  const theme = SIGNAL_THEMES[item.type] || FALLBACK_THEME;

  // Derive slug-safe pillar for URL
  const pillarSlug = item.pillar.toLowerCase().replace(/[^a-z0-9]/g, "-");

  const compData = COMPETITOR_SLUG_MAP.get(item.company.slug);
  const domain = 'domain' in (compData ?? {}) ? (compData as any).domain : undefined;
  const logoUrl = 'logo_url' in (compData ?? {}) ? (compData as any).logo_url : undefined;

  return (
    <div className={cn(
      "group relative flex flex-col border-b border-gray-100 last:border-0 transition-all duration-200",
      isExpanded
        ? "bg-white my-3 rounded-lg shadow-[0_2px_12px_rgba(0,0,0,0.04)] border-transparent z-10"
        : "bg-white hover:shadow-[0_2px_8px_rgba(0,0,0,0.02)] z-0"
    )}>
      {/* Background Wash */}
      <div className={cn(
        "absolute inset-0 pointer-events-none transition-colors duration-200",
        isExpanded ? "rounded-lg" : "",
        theme.wash
      )} />

      {/* Left Vertical Accent */}
      <div className={cn(
        "absolute left-0 top-0 bottom-0 w-1 transition-all duration-200",
        isExpanded ? "rounded-l-lg opacity-100" : "opacity-50 group-hover:opacity-100",
        theme.accent
      )} />

      {/* Main Row Content */}
      <div
        className="relative px-6 py-4 flex flex-col md:flex-row md:items-start gap-4 cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <CompanyLogo
              name={item.company.name}
              domain={domain}
              logoUrl={logoUrl}
              size={22}
              compact
              className="shrink-0"
            />
            <span className="text-[13px] font-extrabold text-gray-900 tracking-tight">
              {item.company.name}
            </span>
            <span className={cn("text-[10px] font-black uppercase tracking-widest", theme.text)}>
              · {item.type}
            </span>
          </div>
          <h3 className="text-[15px] font-extrabold text-gray-900 leading-snug mb-1">
            {item.title}
          </h3>
          <p className="text-[13px] font-medium text-gray-600 leading-relaxed pr-8 line-clamp-2 md:line-clamp-1">
            {item.summary}
          </p>
        </div>

        {/* Right Metadata & Action */}
        <div className="flex md:flex-col items-center md:items-end justify-between md:justify-start gap-3 shrink-0 md:w-48 pt-1">
          <div className="text-[11px] font-bold text-gray-400">
            {item.date}{item.geography && ` · ${item.geography}`}
          </div>
          <button className="flex items-center gap-1.5 text-[12px] font-bold text-[#A05AFF] transition-all group-hover:text-[#A05AFF]/80 mt-auto">
            {isExpanded ? "Close" : "View Details"}
            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-300", isExpanded && "rotate-180")} />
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
                    <h4 className="text-[11px] font-extrabold text-gray-400 uppercase tracking-widest mb-1">
                      Why it matters
                    </h4>
                    <p className="text-[13px] font-medium text-gray-900 leading-relaxed mb-4">
                      {item.whyItMatters}
                    </p>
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

                  <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-md transition-colors">
                    <MessageSquare className="w-3.5 h-3.5" />
                    Discuss
                  </button>
                  <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-md transition-colors">
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
