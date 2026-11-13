"use client";

import { useEffect, useState } from "react";
import { ComposableMap, Geographies, Geography, Graticule, Marker, Sphere } from "react-simple-maps";
import { ExpansionEvent } from "@/data/mockExpansion";
import { cn } from "@/lib/utils";
import { Pause, Play } from "lucide-react";

const geoUrl = "https://unpkg.com/world-atlas@2.0.2/countries-110m.json";

export type ExpansionRegion = {
  name: string;
  color: string;
  coordinates: [number, number];
  events: ExpansionEvent[];
  competitors: Array<{ slug: string; name: string }>;
  summary: string;
};

const TYPE_COLORS: Record<string, string> = {
  facility: "#B56CFF",
  office: "#35D6C8",
  "market-entry": "#FF7DAD",
  "service-expansion": "#49C9F2",
  acquisition: "#5B8CFF",
  hiring: "#35D6C8",
  contract: "#F6AD55",
};

export default function ExpansionMap({
  events,
  regions,
  activeRegion,
  onHoverRegion,
  onSelectRegion,
}: {
  events: ExpansionEvent[];
  regions: ExpansionRegion[];
  activeRegion: string | null;
  onHoverRegion: (region: string | null) => void;
  onSelectRegion: (region: string) => void;
}) {
  const active = regions.find((region) => region.name === activeRegion);
  const [globeRotation, setGlobeRotation] = useState(15);
  const [rotationEnabled, setRotationEnabled] = useState(true);
  const [isPointerInside, setIsPointerInside] = useState(false);

  // Rotate slowly by default, but pause while someone is exploring the map.
  useEffect(() => {
    if (!rotationEnabled || isPointerInside) return;
    const timer = window.setInterval(() => {
      setGlobeRotation((current) => (current + 0.3) % 360);
    }, 60);
    return () => window.clearInterval(timer);
  }, [rotationEnabled, isPointerInside]);

  return (
    <section className="relative flex min-h-[430px] flex-col overflow-hidden rounded-2xl border border-[#26365E] bg-[#071126] shadow-[0_20px_65px_rgba(0,0,0,0.28)] xl:min-h-[510px]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_52%_45%,rgba(73,91,208,0.18),transparent_53%),radial-gradient(circle_at_82%_12%,rgba(154,78,255,0.11),transparent_35%)]" />
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-sky-300/80">Global footprint</p>
          <h3 className="mt-1 text-sm font-bold text-white">Expansion activity map</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-300 sm:inline-flex">
            Hover to preview · Click to pin
          </span>
          <button
            type="button"
            onClick={() => setRotationEnabled((current) => !current)}
            aria-pressed={!rotationEnabled}
            aria-label={rotationEnabled ? "Pause globe rotation" : "Resume globe rotation"}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[9px] font-bold text-slate-300 transition-colors hover:border-violet-300/40 hover:bg-violet-300/10 hover:text-white"
          >
            {rotationEnabled ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {rotationEnabled ? "Pause spin" : "Resume spin"}
          </button>
        </div>
      </div>

      <div
        className="relative flex min-h-[320px] flex-1 items-center justify-center px-1 py-1 sm:px-3"
        onMouseEnter={() => setIsPointerInside(true)}
        onMouseLeave={() => setIsPointerInside(false)}
        onFocusCapture={() => setIsPointerInside(true)}
        onBlurCapture={() => setIsPointerInside(false)}
      >
        <div className="pointer-events-none absolute h-[75%] w-[75%] rounded-full bg-[radial-gradient(circle,rgba(82,105,255,0.16),rgba(105,69,255,0.06)_48%,transparent_72%)] blur-xl" />
        <ComposableMap
          width={820}
          height={560}
          projection="geoOrthographic"
          projectionConfig={{ rotate: [globeRotation, -8, 0], scale: 250 }}
          className="relative z-10 h-auto max-h-[430px] w-full overflow-visible"
          style={{ filter: "drop-shadow(0 0 24px rgba(47,111,255,0.14))" }}
        >
          <Sphere id="competitive-expansion-globe" fill="#081832" stroke="#2C5E9D" strokeWidth={1.1} />
          <Graticule stroke="#1B3968" strokeWidth={0.55} />
          <Geographies geography={geoUrl}>
            {({ geographies }) =>
              geographies.map((geo) => (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  fill="#14294D"
                  stroke="#294773"
                  strokeWidth={0.55}
                  style={{
                    default: { outline: "none" },
                    hover: { outline: "none", fill: "#1A3764" },
                    pressed: { outline: "none" },
                  }}
                />
              ))
            }
          </Geographies>

          {events.map((event) => {
            const color = TYPE_COLORS[event.type] || "#B56CFF";
            return (
              <Marker
                key={event.id}
                coordinates={[event.geography.longitude, event.geography.latitude]}
                onMouseEnter={() => onHoverRegion(event.geography.region)}
                onFocus={() => onHoverRegion(event.geography.region)}
                onBlur={() => onHoverRegion(null)}
                onClick={() => onSelectRegion(event.geography.region)}
              >
                <circle r={3.6} fill={color} stroke="#EAF2FF" strokeWidth={1.1} opacity={0.92} className="cursor-pointer" />
              </Marker>
            );
          })}

          {regions.map((region) => {
            const isActive = active?.name === region.name;
            return (
              <Marker
                key={region.name}
                coordinates={region.coordinates}
                onMouseEnter={() => onHoverRegion(region.name)}
                onMouseLeave={() => onHoverRegion(null)}
                onFocus={() => onHoverRegion(region.name)}
                onBlur={() => onHoverRegion(null)}
                onClick={() => onSelectRegion(region.name)}
              >
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={"Explore " + region.name + " expansion activity"}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectRegion(region.name);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  <circle r={isActive ? 18 : 13} fill={region.color} opacity={isActive ? 0.16 : 0.09} />
                  <circle r={isActive ? 10 : 7} fill="none" stroke={region.color} strokeWidth={isActive ? 2.2 : 1.4} opacity={0.95} />
                  <circle r={isActive ? 5.5 : 4.3} fill={region.color} stroke="#F8FAFF" strokeWidth={1.1} />
                  {isActive && (
                    <g>
                      <rect x={13} y={-31} width={Math.max(104, region.name.length * 7 + 62)} height={43} rx={9} fill="#101D3B" stroke={region.color} strokeWidth={1.1} />
                      <text x={23} y={-13} fill="#F8FAFF" fontSize={11} fontWeight={700}>{region.name}</text>
                      <text x={23} y={3} fill="#B8C6E6" fontSize={9}>{region.events.length} signals · {region.competitors.length} competitors</text>
                    </g>
                  )}
                </g>
              </Marker>
            );
          })}
        </ComposableMap>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {Object.entries(TYPE_COLORS).filter(([type]) => events.some((event) => event.type === type)).map(([type, color]) => (
            <span key={type} className="inline-flex items-center gap-1.5 text-[9px] font-semibold capitalize text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
              {type.replace("-", " ")}
            </span>
          ))}
        </div>
        <div className={cn("text-[9px] font-semibold", active ? "text-violet-200" : "text-slate-500")}>
          {active ? active.name + " selected · " + active.events.length + " signals" : "Select a glowing region to inspect its signals"}
        </div>
      </div>
    </section>
  );
}
