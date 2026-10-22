"use client";

import { useState, useMemo } from "react";
import IntelligenceItem from "./IntelligenceItem";
import { FilterState, IntelligenceSignal } from "@/lib/types";
import { SearchX } from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizeSignalType, parseSignalDate } from "@/lib/intelligence/normalization";

const SIGNAL_PILLS = [
  "All",
  "M&A",
  "Financial",
  "Pricing",
  "Leadership",
  "Hiring",
  "Product",
  "Expansion",
  "Sustainability",
  "Regulation"
];

export default function WhatChanged({ initialData }: { initialData: IntelligenceSignal[] }) {
  const [secondarySignal, setSecondarySignal] = useState("All");
  const [sortField, setSortField] = useState<"date" | "company" | "signal">("date");

  const filteredData = useMemo(() => {
    let data = initialData.filter((item) => {
      // Match canonical families so values like REGULATORY_ACTION, Regulation
      // and Regulatory all land in the same drill-down.
      if (secondarySignal !== "All") {
        const selected = normalizeSignalType(secondarySignal);
        const itemTypes = [item.type, item.category, item.pillar].map((value) => normalizeSignalType(value));
        if (!itemTypes.includes(selected) && item.type !== secondarySignal && item.category !== secondarySignal) return false;
      }
      return true;
    });

    // Sort a copy of the incoming data; "Most Recent" must actually put
    // the newest dated developments first.
    data.sort((a, b) => {
      if (sortField === "company") return a.company.name.localeCompare(b.company.name);
      if (sortField === "signal") return a.type.localeCompare(b.type);
      const aDate = parseSignalDate(a.date)?.getTime() ?? 0;
      const bDate = parseSignalDate(b.date)?.getTime() ?? 0;
      return bDate - aDate;
    });

    return data;
  }, [initialData, secondarySignal, sortField]);

  return (
    <div className="w-full">
      {/* Header controls only (Title is now handled by CollapsibleSection wrapper) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        {/* Signal Pills */}
        <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1">
          {SIGNAL_PILLS.map((pill) => (
            <button
              key={pill}
              onClick={() => setSecondarySignal(pill)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap transition-colors",
                secondarySignal === pill
                  ? "bg-[var(--color-brand-primary)] text-white shadow-sm"
                  : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300 shadow-sm"
              )}
            >
              {pill}
            </button>
          ))}
        </div>

        {/* Sort Control */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[12px] font-bold text-gray-400 uppercase tracking-widest">Sort by:</span>
          <select 
            className="text-[13px] font-bold text-gray-700 bg-transparent rounded-md py-1 outline-none focus:text-[var(--color-brand-primary)] cursor-pointer"
            value={sortField}
            onChange={(e) => setSortField(e.target.value as any)}
          >
            <option value="date">Most Recent</option>
            <option value="company">Company</option>
            <option value="signal">Signal</option>
          </select>
        </div>
      </div>

      {/* Vertical Feed */}
      {filteredData.length > 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100 overflow-hidden">
          {filteredData.map((item) => (
            <IntelligenceItem
              key={item.id}
              item={item}
            />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-12 shadow-sm flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
            <SearchX className="w-6 h-6 text-gray-400" />
          </div>
          <h3 className="text-[15px] font-extrabold text-gray-900 mb-1">No intelligence found</h3>
          <p className="text-[13px] font-medium text-gray-500 max-w-sm leading-relaxed">
            Try changing your filters or widening the time range.
          </p>
        </div>
      )}
    </div>
  );
}
