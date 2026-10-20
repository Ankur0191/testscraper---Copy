"use client";

import { useState, useMemo } from "react";
import IntelHeader from "@/components/intel/IntelHeader";
import IntelFilters from "@/components/intel/IntelFilters";
import WhatChanged from "@/components/intel/WhatChanged";
import ExecutiveBrief from "@/components/intel/ExecutiveBrief";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import CompetitiveLandscape from "@/components/intel/CompetitiveLandscape";
import BusinessServiceMix from "@/components/intel/BusinessServiceMix";
import CompetitiveExpansion from "@/components/intel/CompetitiveExpansion";
import { MOCK_COMPETITORS } from "@/data/mockCompetitors";
import { FilterState, IntelligenceSignal } from "@/lib/types";
import { MOCK_INTELLIGENCE } from "@/data/mockIntelligence";
import { fetchAllDevelopments } from "./actions";
import { useEffect } from "react";
import type { DevelopmentRow } from "@/lib/supabase/types";

export default function IntelPage() {
  const [filters, setFilters] = useState<FilterState>({
    competitor: [],
    signal: [],
    geography: [],
    businessLine: [],
    function: [],
    time: "Last 90 Days",
  });

  const [sectionVisibility, setSectionVisibility] = useState({
    brief: true,
    feed: true,
    landscape: true,
    mix: true,
    expansion: true,
  });

  const [allSignals, setAllSignals] = useState<IntelligenceSignal[]>(MOCK_INTELLIGENCE);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const devs = await fetchAllDevelopments();
        if (devs && devs.length > 0) {
          const mapped: IntelligenceSignal[] = devs.map(d => ({
            id: d.id,
            company: {
              name: d.company_name,
              slug: d.company_id,
            },
            pillar: d.category,
            type: d.event_type,
            category: d.category,
            title: d.title,
            summary: d.summary,
            whyItMatters: d.why_it_matters || undefined,
            date: new Date(d.published_at || d.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
            geography: d.geography || undefined,
            businessLine: d.business_line || undefined,
            source: {
              name: d.source_title,
              url: d.source_url,
              publishedAt: d.published_at,
            }
          }));
          setAllSignals(mapped);
        }
      } catch (err) {
        console.error("Failed to fetch developments for intel page, falling back to mock", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredIntelligence = useMemo(() => {
    return allSignals.filter((item) => {
      if (filters.competitor.length > 0 && !filters.competitor.includes(item.company.name)) return false;
      if (filters.signal.length > 0 && !filters.signal.includes(item.type) && (!item.category || !filters.signal.includes(item.category))) return false;
      if (filters.geography.length > 0 && item.geography && !filters.geography.includes(item.geography)) return false;
      if (filters.businessLine.length > 0 && item.businessLine && !filters.businessLine.includes(item.businessLine)) return false;
      if (filters.function.length > 0 && item.function && !filters.function.includes(item.function)) return false;
      return true;
    });
  }, [filters, allSignals]);

  const toggleSection = (id: keyof typeof sectionVisibility) => {
    setSectionVisibility((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const setAllSections = (isOpen: boolean) => {
    setSectionVisibility({
      brief: isOpen,
      feed: isOpen,
      landscape: isOpen,
      mix: isOpen,
      expansion: isOpen,
    });
  };

  return (
    <div className="flex flex-col min-h-full">
      <IntelHeader
        timeFilter={filters.time}
        setTimeFilter={(t) => setFilters(f => ({ ...f, time: t }))}
        onExpandAll={() => setAllSections(true)}
        onCollapseAll={() => setAllSections(false)}
      />
      <IntelFilters filters={filters} setFilters={setFilters} />

      <div className="flex-1 px-4 sm:px-6 py-6 lg:px-8">
        <div className="space-y-3">
          <CollapsibleSection
            id="brief"
            title="Executive Brief"
            subtitle="High-level metrics and active themes across the competitive set."
            isOpen={sectionVisibility.brief}
            onToggle={() => toggleSection("brief")}
            themeClass="bg-[#A05AFF]/[0.02] border-[#A05AFF]/20"
          >
            <ExecutiveBrief intelligence={filteredIntelligence} />
          </CollapsibleSection>

          <CollapsibleSection
            id="feed"
            title="What Changed"
            subtitle="The latest verified intelligence across all selected competitors."
            isOpen={sectionVisibility.feed}
            onToggle={() => toggleSection("feed")}
            headerRight={
              <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-black text-[#4BCBEB] uppercase tracking-widest bg-[#4BCBEB]/10 px-2.5 py-1 rounded-full">
                <span>{filteredIntelligence.length}</span>
                <span className="w-1 h-1 bg-[#4BCBEB] rounded-full mx-0.5" />
                <span>Developments</span>
              </div>
            }
            themeClass="bg-[#4BCBEB]/[0.02] border-[#4BCBEB]/20"
          >
            <WhatChanged initialData={filteredIntelligence} />
          </CollapsibleSection>

          <CollapsibleSection
            id="landscape"
            title="Competitive Landscape"
            subtitle="A structural view of the market, ranked by recent strategic activity."
            isOpen={sectionVisibility.landscape}
            onToggle={() => toggleSection("landscape")}
            headerRight={
              <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-black text-[#1BCFB4] uppercase tracking-widest bg-[#1BCFB4]/10 px-2.5 py-1 rounded-full">
                <span>{MOCK_COMPETITORS.length}</span>
                <span className="w-1 h-1 bg-[#1BCFB4] rounded-full mx-0.5" />
                <span>Tracked Competitors</span>
              </div>
            }
            themeClass="bg-[#1BCFB4]/[0.02] border-[#1BCFB4]/20"
          >
            <CompetitiveLandscape intelligence={filteredIntelligence} filters={filters} />
          </CollapsibleSection>

          <BusinessServiceMix
            filters={filters}
            isCollapsed={!sectionVisibility.mix}
            onToggle={() => toggleSection("mix")}
          />

          <CompetitiveExpansion
            filters={filters}
            isCollapsed={!sectionVisibility.expansion}
            onToggle={() => toggleSection("expansion")}
          />
        </div>
      </div>
    </div>
  );
}
