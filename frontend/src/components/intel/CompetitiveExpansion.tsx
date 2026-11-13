"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Building2, ChevronRight, Globe2, MapPin, Radio, Sparkles, Users } from "lucide-react";
import { FilterState } from "@/lib/types";
import { MOCK_EXPANSION_EVENTS, ExpansionEvent } from "@/data/mockExpansion";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import ExpansionMap, { ExpansionRegion } from "./ExpansionMap";

const REGION_META: Record<string, { coordinates: [number, number]; color: string }> = {
  "North America": { coordinates: [-101, 37], color: "#43D7FF" },
  Europe: { coordinates: [14, 49], color: "#B56CFF" },
  "Middle East": { coordinates: [47, 27], color: "#F6AD55" },
  APAC: { coordinates: [121, 9], color: "#D86BFF" },
  India: { coordinates: [78, 21], color: "#35D6C8" },
  "Latin America": { coordinates: [-61, -15], color: "#FF7DAD" },
};

function formatType(type: string) {
  return type.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function sortByDate(a: ExpansionEvent, b: ExpansionEvent) {
  return new Date(b.date).getTime() - new Date(a.date).getTime();
}

function getRegionSummary(events: ExpansionEvent[], competitors: Array<{ slug: string; name: string }>) {
  const locations = Array.from(new Set(events.map((event) => event.geography.country)));
  const activityTypes = Array.from(new Set(events.map((event) => formatType(event.type).toLowerCase())));
  const locationText = locations.length > 3
    ? locations.slice(0, 3).join(", ") + " and " + (locations.length - 3) + " more"
    : locations.join(", ");
  return events.length + " signals across " + competitors.length + " competitors. Recent activity spans " +
    locationText + " and includes " + activityTypes.slice(0, 3).join(", ") + ".";
}

export default function CompetitiveExpansion({
  filters,
  isCollapsed,
  onToggle,
}: {
  filters: FilterState;
  isCollapsed: boolean;
  onToggle: () => void;
}) {
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    return MOCK_EXPANSION_EVENTS.filter((event) => {
      if (filters.competitor.length > 0 && !filters.competitor.includes(event.companyName)) return false;

      if (filters.signal.length > 0) {
        const wantsMA = filters.signal.includes("M&A");
        const wantsHiring = filters.signal.includes("Hiring");
        const wantsContract = filters.signal.includes("Contract");
        const wantsExpansion = filters.signal.includes("Expansion");
        const matchesType =
          (wantsMA && event.type === "acquisition") ||
          (wantsHiring && event.type === "hiring") ||
          (wantsContract && event.type === "contract") ||
          (wantsExpansion && ["facility", "office", "market-entry", "service-expansion"].includes(event.type));

        if ((wantsMA || wantsHiring || wantsContract || wantsExpansion) && !matchesType) return false;
      }

      if (filters.geography.length > 0 && !filters.geography.some((value) =>
        value.toLowerCase() === event.geography.region.toLowerCase() ||
        value.toLowerCase() === event.geography.country.toLowerCase()
      )) return false;

      if (filters.businessLine.length > 0 && event.businessLine && !filters.businessLine.includes(event.businessLine)) return false;
      return true;
    });
  }, [filters]);

  const regions = useMemo<ExpansionRegion[]>(() => {
    const grouped = new Map<string, ExpansionEvent[]>();
    filteredEvents.forEach((event) => {
      const name = event.geography.region;
      if (!grouped.has(name)) grouped.set(name, []);
      grouped.get(name)!.push(event);
    });

    return Array.from(grouped.entries()).map(([name, regionEvents]) => {
      const events = [...regionEvents].sort(sortByDate);
      const competitorMap = new Map<string, { slug: string; name: string }>();
      events.forEach((event) => competitorMap.set(event.companySlug, { slug: event.companySlug, name: event.companyName }));
      const competitors = Array.from(competitorMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      const meta = REGION_META[name] ?? { coordinates: [0, 0] as [number, number], color: "#B56CFF" };

      return {
        name,
        color: meta.color,
        coordinates: meta.coordinates,
        events,
        competitors,
        summary: getRegionSummary(events, competitors),
      };
    }).sort((a, b) => b.events.length - a.events.length);
  }, [filteredEvents]);

  const activeRegion = regions.find((region) => region.name === hoveredRegion) ??
    regions.find((region) => region.name === selectedRegion) ??
    regions[0] ?? null;

  const activeCompetitorCount = new Set(filteredEvents.map((event) => event.companySlug)).size;
  const activeCountryCount = new Set(filteredEvents.map((event) => event.geography.country)).size;
  const topRegion = regions[0];
  const executiveTakeaway = topRegion
    ? topRegion.name + " currently leads the tracked footprint with " + topRegion.events.length +
      " signals across " + topRegion.competitors.length + " competitors."
    : "No expansion signals match the current filters.";

  const selectRegion = (region: string) => {
    setSelectedRegion((current) => current === region ? null : region);
    setHoveredRegion(null);
  };

  const metricCards = [
    { label: "Expanding competitors", value: activeCompetitorCount, icon: Users, accent: "#B56CFF" },
    { label: "Expansion signals", value: filteredEvents.length, icon: Radio, accent: "#43D7FF" },
    { label: "Active regions", value: regions.length, icon: MapPin, accent: "#35D6C8" },
    { label: "Countries covered", value: activeCountryCount, icon: Globe2, accent: "#F6AD55" },
  ];

  return (
    <CollapsibleSection
      id="expansion"
      title="Competitive Expansion"
      subtitle="Where competitors are building presence and increasing activity."
      isOpen={!isCollapsed}
      onToggle={onToggle}
      darkHeader
      headerRight={
        <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-violet-300/20 bg-violet-300/[0.08] px-3 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-violet-200">
          <Globe2 className="h-3 w-3" />
          <span>Global</span>
          <span className="h-1 w-1 rounded-full bg-violet-300" />
          <span>{filters.time || "Last 90 Days"}</span>
        </div>
      }
      themeClass="border-[#27375E] bg-[#070D1C] shadow-[0_24px_70px_rgba(15,23,42,0.2)]"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[190px_minmax(370px,1.28fr)_minmax(320px,0.96fr)]">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-1">
            {metricCards.map((metric) => {
              const Icon = metric.icon;
              return (
                <div key={metric.label} className="flex min-h-[82px] items-center gap-3 rounded-xl border border-white/10 bg-white/[0.045] px-3 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ color: metric.accent, backgroundColor: metric.accent + "20" }}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-2xl font-black leading-none tracking-tight text-white tabular-nums">{metric.value}</p>
                    <p className="mt-1 text-[10px] font-semibold leading-tight text-slate-400">{metric.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <ExpansionMap
            events={filteredEvents}
            regions={regions}
            activeRegion={activeRegion?.name ?? null}
            onHoverRegion={setHoveredRegion}
            onSelectRegion={selectRegion}
          />

          <aside className="flex min-h-[430px] flex-col overflow-hidden rounded-2xl border border-violet-400/35 bg-[linear-gradient(160deg,rgba(39,24,75,0.84),rgba(11,19,40,0.98)_48%)] shadow-[0_18px_55px_rgba(0,0,0,0.25)] xl:min-h-[510px]">
            {activeRegion ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.07]" style={{ color: activeRegion.color }}>
                      <Globe2 className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-black text-white">{activeRegion.name}</h3>
                      <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                        {activeRegion.events.length} signals · {activeRegion.competitors.length} competitors
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xl font-black leading-none text-white tabular-nums">{activeRegion.events.length}</p>
                    <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">Signals</p>
                  </div>
                </div>

                <div className="px-4 pt-3">
                  <div className="rounded-xl border border-violet-300/25 bg-violet-300/[0.08] p-3">
                    <div className="mb-1.5 flex items-center gap-2 text-violet-200">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-black uppercase tracking-[0.14em]">Regional Zist</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-200">{activeRegion.summary}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between px-4 pb-2 pt-4">
                  <h4 className="flex items-center gap-2 text-[11px] font-extrabold text-white">
                    <Activity className="h-3.5 w-3.5 text-violet-300" />
                    Key signals ({activeRegion.events.length})
                  </h4>
                  <span className="text-[9px] font-semibold text-slate-500">Select an event</span>
                </div>

                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
                  {activeRegion.events.slice(0, 5).map((event) => (
                    <Link
                      key={event.id}
                      href={"/competitors/" + event.companySlug + "?pillar=geography"}
                      className="group flex items-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2 transition-colors hover:border-violet-300/20 hover:bg-white/[0.055] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                      title={"Open " + event.companyName + " intelligence"}
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-violet-200">
                        <Building2 className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[10px] font-bold leading-snug text-slate-100 group-hover:text-white">{event.title}</p>
                        <p className="mt-1 truncate text-[9px] font-medium text-slate-400">{event.companyName} · {event.geography.country} · {event.date}</p>
                        {event.implication && <p className="mt-1 line-clamp-2 text-[9px] leading-relaxed text-slate-500">{event.implication}</p>}
                      </div>
                      <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-500 transition-colors group-hover:text-violet-200" />
                    </Link>
                  ))}
                </div>

                <div className="border-t border-white/10 px-4 py-3">
                  <p className="mb-2 text-[9px] font-black uppercase tracking-[0.14em] text-slate-500">Competitors active here</p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRegion.competitors.map((competitor) => (
                      <Link
                        key={competitor.slug}
                        href={"/competitors/" + competitor.slug + "?pillar=geography"}
                        className="rounded-lg border border-white/10 bg-white/[0.045] px-2 py-1 text-[9px] font-bold text-slate-300 transition-colors hover:border-violet-300/40 hover:bg-violet-300/10 hover:text-white"
                      >
                        {competitor.name}
                      </Link>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <Globe2 className="mb-3 h-8 w-8 text-slate-600" />
                <p className="text-sm font-bold text-white">No regional signals</p>
                <p className="mt-1 text-xs text-slate-500">Adjust the dashboard filters to see expansion intelligence here.</p>
              </div>
            )}
          </aside>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-violet-300/20 bg-[linear-gradient(100deg,rgba(72,41,123,0.32),rgba(16,28,55,0.85))] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-400/15 text-violet-200">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-violet-200">Executive takeaway</p>
              <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-100">{executiveTakeaway}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end text-[9px] font-semibold text-slate-500 sm:self-center">
            <Activity className="h-3.5 w-3.5 text-emerald-300" />
            Based on current filters
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0B1428] p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-[11px] font-extrabold text-white">Regional activity overview</h4>
              <p className="mt-0.5 text-[9px] text-slate-500">Hover to preview a region. Click to keep its intelligence panel open.</p>
            </div>
            {selectedRegion && (
              <button
                type="button"
                onClick={() => setSelectedRegion(null)}
                className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[9px] font-bold text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                Clear pinned region
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {regions.map((region) => {
              const isActive = activeRegion?.name === region.name;
              const isPinned = selectedRegion === region.name;
              return (
                <button
                  key={region.name}
                  type="button"
                  onMouseEnter={() => setHoveredRegion(region.name)}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onFocus={() => setHoveredRegion(region.name)}
                  onBlur={() => setHoveredRegion(null)}
                  onClick={() => selectRegion(region.name)}
                  aria-pressed={isPinned}
                  className={"group flex min-h-[72px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 " +
                    (isActive ? "border-violet-300/70 bg-violet-300/[0.12] shadow-[0_0_18px_rgba(167,105,255,0.12)]" : "border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.06]")}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ color: region.color, backgroundColor: region.color + "20" }}>
                    <MapPin className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] font-bold text-slate-100">{region.name}</span>
                    <span className="mt-1 block text-[9px] text-slate-500">{region.events.length} signals · {region.competitors.length} competitors</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-200" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </CollapsibleSection>
  );
}
