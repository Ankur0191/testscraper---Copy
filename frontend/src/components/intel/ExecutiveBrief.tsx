"use client";

import { motion } from "framer-motion";
import { ChevronRight, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { IntelligenceSignal } from "@/lib/types";
import Link from "next/link";
import { normalizeSignalType, normalizeThemeName } from "@/lib/intelligence/normalization";

const CATEGORY_IMPLICATIONS: Record<string, string> = {
  "Sustainability": "Assurance and reporting capabilities gaining attention",
  "Product": "Market-access and testing activity increasing",
  "M&A": "Capability expansion through acquisition",
  "Leadership": "Executive restructuring and strategic shifts",
  "Financial": "Benchmark growth and margin trajectory",
  "Expansion": "Geographical and operational footprint growing",
  "Technology": "Digital delivery and operations restructuring",
  "Regulatory": "Regulatory and compliance requirements shifting market expectations",
  "Partnership": "Partners are broadening market reach and service capabilities",
  "Contract": "New customer commitments may reshape competitive positioning",
  "Hiring": "Workforce investment points to changing capability demand",
  "Pricing": "Pricing moves may signal margin or market-position changes",
};

// ── Color system per signal type ─────────────────────────────────────────────
const SIGNAL_CONFIG: Record<string, { text: string; bg: string; bar: string; border: string; dot: string }> = {
  "M&A":          { text: "text-[#9E58FF]", bg: "bg-[#9E58FF]/10", bar: "bg-[#9E58FF]",  border: "border-[#9E58FF]/20", dot: "#9E58FF" },
  "Financial":    { text: "text-[#4BCBEB]", bg: "bg-[#4BCBEB]/10", bar: "bg-[#4BCBEB]",  border: "border-[#4BCBEB]/20", dot: "#4BCBEB" },
  "Leadership":   { text: "text-[#1BCFB4]", bg: "bg-[#1BCFB4]/10", bar: "bg-[#1BCFB4]",  border: "border-[#1BCFB4]/20", dot: "#1BCFB4" },
  "Pricing":      { text: "text-[#FE9496]", bg: "bg-[#FE9496]/10", bar: "bg-[#FE9496]",  border: "border-[#FE9496]/20", dot: "#FE9496" },
  "Product":      { text: "text-[#A05AFF]", bg: "bg-[#A05AFF]/10", bar: "bg-[#A05AFF]",  border: "border-[#A05AFF]/20", dot: "#A05AFF" },
  "Hiring":       { text: "text-[#1BCFB4]", bg: "bg-[#1BCFB4]/10", bar: "bg-[#1BCFB4]",  border: "border-[#1BCFB4]/20", dot: "#1BCFB4" },
  "Expansion":    { text: "text-[#9E58FF]", bg: "bg-[#9E58FF]/10", bar: "bg-[#9E58FF]",  border: "border-[#9E58FF]/20", dot: "#9E58FF" },
  "Sustainability":{ text: "text-[#A05AFF]",bg: "bg-[#A05AFF]/10", bar: "bg-[#A05AFF]",  border: "border-[#A05AFF]/20", dot: "#A05AFF" },
  "Regulation":   { text: "text-[#FE9496]", bg: "bg-[#FE9496]/10", bar: "bg-[#FE9496]",  border: "border-[#FE9496]/20", dot: "#FE9496" },
  "Regulatory":   { text: "text-[#FE9496]", bg: "bg-[#FE9496]/10", bar: "bg-[#FE9496]",  border: "border-[#FE9496]/20", dot: "#FE9496" },
  "Contract":     { text: "text-[#4BCBEB]", bg: "bg-[#4BCBEB]/10", bar: "bg-[#4BCBEB]",  border: "border-[#4BCBEB]/20", dot: "#4BCBEB" },
  "Partnership":  { text: "text-[#1BCFB4]", bg: "bg-[#1BCFB4]/10", bar: "bg-[#1BCFB4]",  border: "border-[#1BCFB4]/20", dot: "#1BCFB4" },
};
const DEFAULT_CFG = { text: "text-gray-500", bg: "bg-gray-100", bar: "bg-gray-300", border: "border-gray-200", dot: "#9ca3af" };
function cfg(type: string) { return SIGNAL_CONFIG[type] ?? DEFAULT_CFG; }

type Metric = { label: string; value: number; change: string; positive: boolean; neutral?: boolean; type: string };

export default function ExecutiveBrief({ intelligence }: { intelligence: IntelligenceSignal[] }) {
  // ── Metrics ─────────────────────────────────────────────────────────────────
  const metrics: Metric[] = [
    { label: "Developments", value: intelligence.length,                                            change: "",   positive: false, neutral: true, type: "Expansion"  },
    { label: "M&A",          value: intelligence.filter(s => normalizeSignalType(s.type, s.category) === "M&A").length,              change: "",   positive: false, neutral: true, type: "M&A"        },
    { label: "Leadership",   value: intelligence.filter(s => normalizeSignalType(s.type, s.category) === "Leadership").length,       change: "",   positive: false, neutral: true, type: "Leadership" },
    { label: "Expansion",    value: intelligence.filter(s => normalizeSignalType(s.type, s.category) === "Expansion").length,        change: "",   positive: false, neutral: true, type: "Expansion"  },
    { label: "Product",      value: intelligence.filter(s => normalizeSignalType(s.type, s.category) === "Product").length,          change: "",   positive: false, neutral: true, type: "Product"    },
    { label: "Financial",    value: intelligence.filter(s => normalizeSignalType(s.type, s.category) === "Financial").length,        change: "",   positive: false, neutral: true, type: "Financial" },
    { label: "Sustain.",     value: intelligence.filter(s => normalizeSignalType(s.type, s.category) === "Sustainability").length,   change: "",   positive: false, neutral: true, type: "Sustainability" },
  ];

  // ── Signal Matrix ────────────────────────────────────────────────────────────
  // Group real intelligence dynamically into themes based on category/type
  const themeMap = new Map<string, IntelligenceSignal[]>();
  intelligence.forEach(s => {
    const themeName = normalizeThemeName(s.category || s.type);
    if (!themeMap.has(themeName)) themeMap.set(themeName, []);
    themeMap.get(themeName)!.push(s);
  });

  const activeThemes = Array.from(themeMap.entries())
    .map(([theme, signals]) => ({
      theme,
      implication: CATEGORY_IMPLICATIONS[theme] || "Strategic shifts affecting competitive positioning",
      activeCount: signals.length,
      activeCompanies: Array.from(new Set(signals.map(s => s.company?.name ?? (s.company as any)))),
    }))
    .sort((a, b) => b.activeCount - a.activeCount) // Sort by most active
    .slice(0, 4); // Only show top 4 active themes

  // ── Key Developments ─────────────────────────────────────────────────────────
  const keyDevelopments = intelligence.slice(0, 4);

  if (intelligence.length === 0) {
    return (
      <div className="text-gray-400 font-medium text-[14px] py-8 text-center">
        No intelligence matches current filters.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">

      {/* ── Row 1: Metric chips ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
        {metrics.map((m, idx) => {
          const c = cfg(m.type);
          const TrendIcon = m.neutral ? Minus : m.positive ? TrendingUp : TrendingDown;
          return (
            <motion.div
              key={m.label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className={cn(
                "bg-white border rounded-xl px-3 py-3 flex flex-col gap-1 shadow-sm relative overflow-hidden",
                c.border
              )}
            >
              {/* Colored top accent bar */}
              <div className={cn("absolute top-0 left-0 right-0 h-0.5 rounded-t-xl", c.bar)} />
              <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-tight mt-1">
                {m.label}
              </span>
              <div className="flex items-baseline gap-1">
                <span className={cn("text-[22px] font-black leading-none", c.text)}>{m.value}</span>
                {m.change && (
                  <span className={cn(
                    "text-[10px] font-bold flex items-center gap-0.5",
                    m.neutral ? "text-gray-400" : m.positive ? "text-[#1BCFB4]" : "text-[#FE9496]"
                  )}>
                    <TrendIcon className="w-2.5 h-2.5" strokeWidth={2.5} />
                    {m.change}
                  </span>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* ── Row 2: Signals Matrix + Key Developments ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">

        {/* Executive Signals Table — NO overflow, stacks on mobile */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gradient-to-r from-[#A05AFF]/5 to-transparent flex items-center justify-between">
            <h3 className="text-[11px] font-black text-[#A05AFF] tracking-widest uppercase flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#A05AFF] animate-pulse" />
              Executive Signals
            </h3>
            <span className="text-[10px] font-bold text-gray-400">{activeThemes.length} active themes</span>
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/60">
                  <th className="py-2.5 px-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Theme</th>
                  <th className="py-2.5 px-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Competitors Active</th>
                  <th className="py-2.5 px-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center w-16">Signals</th>
                  <th className="py-2.5 px-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Implication</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {activeThemes.length > 0 ? activeThemes.map((theme, i) => {
                  const c = cfg(theme.theme);
                  const maxCount = Math.max(...activeThemes.map(t => t.activeCount), 1);
                  return (
                    <tr key={theme.theme} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <span className={cn("text-[12px] font-extrabold px-2 py-0.5 rounded-md", c.text, c.bg)}>
                          {theme.theme}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {theme.activeCompanies.map(company => (
                            <span key={company} className="text-[10px] font-semibold text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded">
                              {company}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col items-center gap-1">
                          <span className={cn("text-[16px] font-black tabular-nums", c.text)}>{theme.activeCount}</span>
                          {/* Relative activity bar */}
                          <div className="w-10 h-1 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className={cn("h-full rounded-full", c.bar)}
                              style={{ width: `${(theme.activeCount / maxCount) * 100}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-5 text-[12px] font-semibold text-gray-600 leading-snug max-w-[200px]">
                        {theme.implication}
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[13px] font-medium text-gray-400">
                      No active themes in current dataset.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile — stacked cards (no table, no overflow) */}
          <div className="sm:hidden divide-y divide-gray-100">
            {activeThemes.length > 0 ? activeThemes.map((theme) => {
              const c = cfg(theme.theme);
              const maxCount = Math.max(...activeThemes.map(t => t.activeCount), 1);
              return (
                <div key={theme.theme} className="px-4 py-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className={cn("text-[12px] font-extrabold px-2 py-0.5 rounded-md", c.text, c.bg)}>
                      {theme.theme}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full", c.bar)} style={{ width: `${(theme.activeCount / maxCount) * 100}%` }} />
                      </div>
                      <span className={cn("text-[14px] font-black", c.text)}>{theme.activeCount}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {theme.activeCompanies.map(company => (
                      <span key={company} className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                        {company}
                      </span>
                    ))}
                  </div>
                  {theme.implication && (
                    <p className="text-[11px] text-gray-500 font-medium leading-snug">{theme.implication}</p>
                  )}
                </div>
              );
            }) : (
              <div className="py-6 text-center text-[13px] text-gray-400">No active themes.</div>
            )}
          </div>
        </div>

        {/* Key Developments */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gradient-to-r from-[#4BCBEB]/5 to-transparent">
            <h4 className="text-[11px] font-black text-[#4BCBEB] uppercase tracking-widest flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4BCBEB]" />
              Key Developments
            </h4>
          </div>
          <div className="divide-y divide-gray-100">
            {keyDevelopments.map((item) => {
              const c = cfg(item.type);
              return (
                <Link
                  key={item.id}
                  href={`/competitors/${item.company.slug}?pillar=${item.pillar.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                  className="group flex items-start gap-3 px-4 py-3 hover:bg-gray-50/70 transition-colors relative"
                >
                  <div className={cn("absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full", c.bar)} />
                  <div className="flex-1 min-w-0 pl-1">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-[12px] font-extrabold text-gray-900 group-hover:text-[#A05AFF] transition-colors">
                        {item.company.name}
                      </span>
                      <span className={cn("shrink-0 text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded", c.text, c.bg)}>
                        {item.type}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-gray-600 leading-snug line-clamp-2">{item.title}</p>
                    <span className="text-[10px] font-bold text-gray-400 mt-0.5 block">{item.date}</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-500 shrink-0 mt-1" />
                </Link>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
