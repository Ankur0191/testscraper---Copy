"use client";

import { useState, useRef, useEffect } from "react";
import { Search, Save, Download, TrendingUp, Users, Layers, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TIME_FILTERS } from "@/lib/constants";
import dynamic from "next/dynamic";
import { MOCK_INTELLIGENCE } from "@/data/mockIntelligence";
import { MOCK_COMPETITORS } from "@/data/mockCompetitors";

const CompetitivePulse = dynamic(
  () => import("@/components/intel/CompetitivePulse"),
  { ssr: false }
);

function getDateThreshold(timeFilter: string): Date {
  const now = new Date();
  const d = new Date(now);
  if (timeFilter === "Last 7 Days") d.setDate(now.getDate() - 7);
  else if (timeFilter === "Last 30 Days") d.setDate(now.getDate() - 30);
  else if (timeFilter === "Last 90 Days") d.setDate(now.getDate() - 90);
  else d.setFullYear(2000);
  return d;
}

const MONTH_MAP: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};
function parseSignalDate(dateStr: string): Date {
  const parts = dateStr.trim().split(" ");
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = MONTH_MAP[parts[1]];
    const year = parseInt(parts[2], 10);
    if (!isNaN(day) && month !== undefined && !isNaN(year)) {
      return new Date(year, month, day);
    }
  }
  return new Date(dateStr);
}

export default function IntelHeader({
  onCollapseAll,
  onExpandAll,
  timeFilter,
  setTimeFilter,
  title = "Intel",
  subtitle = "The latest developments across Bureau Veritas and its competitive landscape.",
}: {
  onCollapseAll?: () => void;
  onExpandAll?: () => void;
  timeFilter?: string;
  setTimeFilter?: (t: string) => void;
  title?: string;
  subtitle?: string;
}) {
  const [activeTimeFilter, setActiveTimeFilter] = useState(timeFilter || "Last 90 Days");
  const currentFilter = timeFilter || activeTimeFilter;
  const setFilter = setTimeFilter || setActiveTimeFilter;

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close search on outside click
  useEffect(() => {
    if (!searchOpen) return;
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
        setSearchQuery("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [searchOpen]);

  useEffect(() => {
    if (searchOpen) setTimeout(() => inputRef.current?.focus(), 50);
  }, [searchOpen]);

  // Filtered search results
  const threshold = getDateThreshold(currentFilter);
  const filteredSignals = MOCK_INTELLIGENCE.filter(
    (s) => parseSignalDate(s.date) >= threshold
  );
  const searchResults = searchQuery.trim().length > 1
    ? MOCK_INTELLIGENCE.filter(s =>
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.company.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.type.toLowerCase().includes(searchQuery.toLowerCase())
      ).slice(0, 5)
    : [];

  const trackedCompetitors = MOCK_COMPETITORS.filter((c) => !c.isPrimary && c.isTracked);
  const activeSignals = filteredSignals.length;
  const competitorsCt = trackedCompetitors.length;
  const keyThemes = [...new Set(filteredSignals.map((s) => s.type))].length;

  // Export handler
  const handleExport = () => {
    const rows = [
      ["Date", "Company", "Type", "Title"],
      ...MOCK_INTELLIGENCE.map(s => [s.date, s.company.name, s.type, s.title]),
    ];
    const csv = rows.map(r => r.map(c => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rivalmap-intel-${currentFilter.replace(/\s+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const heroMetrics = [
    { value: activeSignals, label: "Active Signals", sublabel: "intelligence items", color: "#A05AFF", bg: "from-[#A05AFF]/10 to-[#A05AFF]/5", border: "border-[#A05AFF]/15", icon: TrendingUp },
    { value: competitorsCt, label: "Competitors", sublabel: "actively tracked", color: "#1BCFB4", bg: "from-[#1BCFB4]/10 to-[#1BCFB4]/5", border: "border-[#1BCFB4]/15", icon: Users },
    { value: keyThemes, label: "Key Themes", sublabel: "signal categories", color: "#4BCBEB", bg: "from-[#4BCBEB]/10 to-[#4BCBEB]/5", border: "border-[#4BCBEB]/15", icon: Layers },
  ];

  return (
    <div className="bg-white border-b border-gray-200/80 shrink-0">

      {/* ── Hero ── */}
      <div className="flex flex-col lg:flex-row">

        {/* ── Left: Info Panel ── */}
        <div className="flex flex-col px-5 lg:px-8 pt-6 pb-5 lg:w-[380px] xl:w-[420px] shrink-0 gap-5">

          {/* Live badge */}
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#A05AFF] bg-[#A05AFF]/8 border border-[#A05AFF]/15 px-2.5 py-1 rounded-full uppercase tracking-wider self-start">
            <span className="w-1.5 h-1.5 rounded-full bg-[#A05AFF] animate-pulse" />
            Live Intelligence
          </span>

          {/* Title + action buttons inline */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-[30px] lg:text-[34px] font-extrabold tracking-tight text-gray-900 leading-none">
                {title}
              </h1>

              {/* ── Action buttons inline with title ── */}
              <div className="flex items-center gap-1.5 ml-auto">

                {/* Search button + dropdown */}
                <div className="relative" ref={searchRef}>
                  <button
                    onClick={() => setSearchOpen(v => !v)}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-all border",
                      searchOpen
                        ? "bg-[#A05AFF]/10 border-[#A05AFF]/30 text-[#A05AFF]"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300"
                    )}
                  >
                    <Search className="w-3 h-3" />
                    <span className="hidden sm:inline">Search</span>
                  </button>

                  {/* Search dropdown */}
                  {searchOpen && (
                    <div className="absolute left-0 top-full mt-2 w-[320px] bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
                      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-gray-100">
                        <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <input
                          ref={inputRef}
                          type="text"
                          value={searchQuery}
                          onChange={e => setSearchQuery(e.target.value)}
                          placeholder="Search signals, companies, themes…"
                          className="flex-1 text-[13px] font-medium outline-none text-gray-800 placeholder-gray-400"
                        />
                        {searchQuery && (
                          <button onClick={() => setSearchQuery("")}>
                            <X className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600" />
                          </button>
                        )}
                      </div>
                      {searchResults.length > 0 ? (
                        <div className="divide-y divide-gray-50">
                          {searchResults.map(r => (
                            <div key={r.id} className="px-4 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="text-[11px] font-black text-[#A05AFF] bg-[#A05AFF]/10 px-1.5 py-0.5 rounded uppercase tracking-wide">{r.type}</span>
                                <span className="text-[11px] font-semibold text-gray-500">{r.company.name}</span>
                              </div>
                              <p className="text-[12px] font-semibold text-gray-800 line-clamp-1">{r.title}</p>
                            </div>
                          ))}
                        </div>
                      ) : searchQuery.length > 1 ? (
                        <div className="px-4 py-5 text-center text-[13px] text-gray-400 font-medium">No results found</div>
                      ) : (
                        <div className="px-4 py-3 text-[12px] text-gray-400 font-medium">Start typing to search intelligence…</div>
                      )}
                    </div>
                  )}
                </div>

                <button className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[12px] font-semibold text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all">
                  <Save className="w-3 h-3" />
                  <span className="hidden sm:inline">Save View</span>
                </button>

                <button
                  onClick={handleExport}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--color-brand-primary)] text-white rounded-lg text-[12px] font-semibold hover:opacity-90 transition-all shadow-sm"
                >
                  <Download className="w-3 h-3" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              </div>
            </div>

            <p className="text-[13px] text-gray-500 leading-relaxed font-medium">
              {subtitle}
            </p>
          </div>

          {/* Metric cards */}
          <div className="grid grid-cols-3 gap-2">
            {heroMetrics.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.label}
                  className={cn(
                    "rounded-xl border p-3 bg-gradient-to-b flex flex-col gap-1",
                    m.bg, m.border
                  )}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" style={{ color: m.color }} strokeWidth={2.5} />
                  <span className="text-[24px] font-extrabold leading-none tracking-tight" style={{ color: m.color }}>
                    {m.value}
                  </span>
                  <span className="text-[10px] font-bold text-gray-700 leading-tight">{m.label}</span>
                  <span className="text-[10px] text-gray-400 leading-tight hidden sm:block">{m.sublabel}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Right: Visualization ── */}
        <div className="relative flex-1 min-h-[240px] lg:min-h-[300px] border-t border-gray-100 lg:border-t-0 lg:border-l lg:border-gray-100 overflow-hidden bg-gradient-to-br from-gray-50/50 to-white">
          <div
            className="absolute inset-0 opacity-[0.015]"
            style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #000 1px, transparent 0)", backgroundSize: "28px 28px" }}
          />
          <CompetitivePulse timeFilter={currentFilter} />
        </div>
      </div>

      {/* ── Time filter bar ── */}
      <div className="px-4 lg:px-8 py-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/50">
        <div className="inline-flex items-center p-0.5 bg-white rounded-lg border border-gray-200 shrink-0 shadow-sm">
          {TIME_FILTERS.map((filter) => {
            const isActive = currentFilter === filter;
            return (
              <button
                key={filter}
                onClick={() => setFilter(filter)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-[12px] font-bold transition-all whitespace-nowrap",
                  isActive ? "bg-[var(--color-brand-primary)] text-white shadow-sm" : "text-gray-500 hover:text-gray-800"
                )}
              >
                {filter}
              </button>
            );
          })}
        </div>

        {(onCollapseAll || onExpandAll) && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={onCollapseAll} className="px-2.5 py-1.5 text-[11px] font-semibold text-gray-500 hover:text-gray-800 bg-white border border-gray-200 rounded-lg hover:border-gray-300 transition-colors">
              Collapse All
            </button>
            <button onClick={onExpandAll} className="px-2.5 py-1.5 text-[11px] font-semibold text-gray-500 hover:text-gray-800 bg-white border border-gray-200 rounded-lg hover:border-gray-300 transition-colors">
              Expand All
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
