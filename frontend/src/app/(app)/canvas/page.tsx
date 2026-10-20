"use client";

import { useState, type ElementType, type ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CircleDollarSign,
  Download,
  FileCheck,
  Globe2,
  Leaf,
  Link2,
  MonitorSmartphone,
  Network,
  RefreshCw,
  SearchX,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TIME_FILTERS } from "@/lib/constants";
import { MOCK_COMPETITORS } from "@/data/mockCompetitors";

// -----------------------------------------------------------------------------
// DATA SHAPE
// -----------------------------------------------------------------------------

type Partner = {
  name: string;
  type: string;
  reason: string;
  change: "New" | "Expanding" | "Stable" | "Watch";
};

type Segment = {
  label: string;
  value: number;
  color: string;
  trend: string;
};

type Resource = {
  value: string;
  label: string;
  trend: string;
};

type ActivityItem = {
  icon: ElementType;
  label: string;
};

type CanvasData = {
  summary: { diff: string; investing: string; revenue: string };
  partners: Partner[];
  activities: ActivityItem[];
  resources: Resource[];
  valueProps: { headline: string; capabilities: string[] };
  relationships: { metric: string; label: string; insight: string };
  channels: { metric: string; label: string; mix: { label: string; pct: number }[] };
  segments: Segment[];
  costs: Segment[];
  revenue: { total: string; trend: string; breakdown: Segment[]; history: number[] };
};

/**
 * UI layer only.
 * Keep the existing CANVAS_DB values as your current local/mock source.
 * Replace this object with verified Supabase-backed data when the data layer is ready.
 */
const CANVAS_DB: Record<string, CanvasData> = {
  "bureau-veritas": {
    summary: {
      diff: "Dominant in Marine and Building/Infra, rapidly pivoting to ESG assurance.",
      investing: "Digital twin analytics and building lifecycle management SaaS.",
      revenue: "Testing (35%), Inspection (40%), Certification (25%).",
    },
    partners: [
      { name: "Dassault Systèmes", type: "Tech Alliance", reason: "Digital twin integration", change: "Expanding" },
      { name: "Cornis", type: "Acquisition", reason: "Wind blade AI analytics", change: "New" },
      { name: "Optel Group", type: "Strategic", reason: "Supply chain traceability", change: "Stable" },
    ],
    activities: [
      { icon: FileCheck, label: "Tech Inspection" },
      { icon: Leaf, label: "ESG Audits" },
      { icon: Globe2, label: "Ship Classing" },
    ],
    resources: [
      { value: "82K+", label: "Experts", trend: "↑ 4%" },
      { value: "400+", label: "Laboratories", trend: "Stable" },
      { value: "€300M", label: "R&D", trend: "↑ 12%" },
    ],
    valueProps: {
      headline: "Global Heritage & Engineering Depth",
      capabilities: ["Risk Reduction", "ESG Leadership", "Asset Lifecycle Mgmt"],
    },
    relationships: { metric: "85%", label: "Multi-year B2B", insight: "High public sector trust" },
    channels: { metric: "140", label: "Countries", mix: [{ label: "Direct", pct: 60 }, { label: "JVs", pct: 25 }, { label: "Digital", pct: 15 }] },
    segments: [
      { label: "Marine/Offshore", value: 30, color: "#A05AFF", trend: "↑ 3%" },
      { label: "Building/Infra", value: 30, color: "#1BCFB4", trend: "↑ 5%" },
      { label: "Agri-Food", value: 20, color: "#4BCBEB", trend: "Stable" },
      { label: "Consumer", value: 20, color: "#FE9496", trend: "↓ 1%" },
    ],
    costs: [
      { label: "Experts", value: 50, color: "#FE9496", trend: "↑ 5%" },
      { label: "Labs", value: 20, color: "#F5A623", trend: "↓ 2%" },
      { label: "Digital R&D", value: 15, color: "#4BCBEB", trend: "↑ 18%" },
      { label: "Travel", value: 15, color: "#A05AFF", trend: "↓ 4%" },
    ],
    revenue: {
      total: "€5.8B",
      trend: "↑ 8%",
      history: [4.2, 4.5, 4.8, 5.2, 5.8],
      breakdown: [
        { label: "Inspection", value: 40, color: "#A05AFF", trend: "↑ 4%" },
        { label: "Testing", value: 35, color: "#4BCBEB", trend: "↑ 12%" },
        { label: "Certification", value: 25, color: "#1BCFB4", trend: "↑ 8%" },
      ],
    },
  },
  sgs: {
    summary: {
      diff: "Global volume leader driven by diversified testing and aggressive M&A roll-ups.",
      investing: "Cybersecurity, life sciences, and automated environmental testing.",
      revenue: "Testing (45%), Inspection (30%), Certification (25%).",
    },
    partners: [
      { name: "Microsoft", type: "Tech Alliance", reason: "Cloud data security", change: "Expanding" },
      { name: "SGS & Co", type: "Joint Venture", reason: "Industrial packaging", change: "Stable" },
    ],
    activities: [
      { icon: Activity, label: "Volume Testing" },
      { icon: Building2, label: "M&A Integration" },
      { icon: Network, label: "Supply Chain" },
    ],
    resources: [
      { value: "98K+", label: "Employees", trend: "↑ 2%" },
      { value: "2.6K", label: "Labs", trend: "↑ 5%" },
      { value: "€400M", label: "Capex", trend: "Stable" },
    ],
    valueProps: {
      headline: "Absolute Independence & Market Dominance",
      capabilities: ["Premium Technical Expertise", "Global Footprint", "Speed"],
    },
    relationships: { metric: "92%", label: "Key Accounts", insight: "Deep integration via API" },
    channels: { metric: "Global", label: "Network", mix: [{ label: "Direct", pct: 70 }, { label: "Acquired", pct: 20 }, { label: "Digital", pct: 10 }] },
    segments: [
      { label: "Life Sciences", value: 35, color: "#A05AFF", trend: "↑ 8%" },
      { label: "Industrial", value: 25, color: "#1BCFB4", trend: "Stable" },
      { label: "Consumer", value: 20, color: "#4BCBEB", trend: "↓ 2%" },
      { label: "Natural Res.", value: 20, color: "#FE9496", trend: "↑ 1%" },
    ],
    costs: [
      { label: "Personnel", value: 52, color: "#FE9496", trend: "↑ 4%" },
      { label: "Labs", value: 30, color: "#F5A623", trend: "Stable" },
      { label: "M&A", value: 10, color: "#4BCBEB", trend: "↑ 12%" },
      { label: "Digital", value: 8, color: "#A05AFF", trend: "↑ 5%" },
    ],
    revenue: {
      total: "€6.6B",
      trend: "↑ 4%",
      history: [5.8, 6.0, 6.1, 6.4, 6.6],
      breakdown: [
        { label: "Testing", value: 45, color: "#A05AFF", trend: "↑ 5%" },
        { label: "Inspection", value: 30, color: "#4BCBEB", trend: "Stable" },
        { label: "Certification", value: 25, color: "#1BCFB4", trend: "↑ 2%" },
      ],
    },
  },
  intertek: {
    summary: {
      diff: "Consumer goods powerhouse with industry-leading margins via ATIQ software ecosystem.",
      investing: "Proprietary SaaS (Alchemy, Inlight) for sticky compliance training.",
      revenue: "Products (60%), Trade (20%), Resources (20%).",
    },
    partners: [
      { name: "Alchemy Systems", type: "Acquisition", reason: "Workforce training SaaS", change: "New" },
      { name: "Roamler", type: "Strategic", reason: "Crowdsourced audits", change: "Expanding" },
    ],
    activities: [
      { icon: Users, label: "Consumer Testing" },
      { icon: MonitorSmartphone, label: "SaaS Dev" },
      { icon: ShieldCheck, label: "Fast Audits" },
    ],
    resources: [
      { value: "44K", label: "Employees", trend: "Stable" },
      { value: "1K", label: "Labs", trend: "Stable" },
      { value: "Proprietary", label: "ATIQ SaaS", trend: "↑ 22%" },
    ],
    valueProps: {
      headline: "Speed to Market & Operational Excellence",
      capabilities: ["Total Quality Assurance", "Cost Efficiency", "SaaS Ecosystem"],
    },
    relationships: { metric: "75%", label: "SaaS Tied", insight: "Extremely high switching costs" },
    channels: { metric: "SaaS", label: "Led", mix: [{ label: "Direct", pct: 40 }, { label: "Software", pct: 50 }, { label: "JVs", pct: 10 }] },
    segments: [
      { label: "Consumer Goods", value: 60, color: "#A05AFF", trend: "↑ 2%" },
      { label: "Energy", value: 20, color: "#1BCFB4", trend: "↑ 6%" },
      { label: "Agri", value: 20, color: "#4BCBEB", trend: "Stable" },
    ],
    costs: [
      { label: "Personnel", value: 45, color: "#FE9496", trend: "↓ 2%" },
      { label: "SaaS R&D", value: 25, color: "#F5A623", trend: "↑ 25%" },
      { label: "Labs", value: 20, color: "#4BCBEB", trend: "Stable" },
      { label: "Facilities", value: 10, color: "#A05AFF", trend: "↓ 5%" },
    ],
    revenue: {
      total: "£3.3B",
      trend: "↑ 5%",
      history: [2.8, 2.9, 3.0, 3.1, 3.3],
      breakdown: [
        { label: "Products", value: 60, color: "#A05AFF", trend: "↑ 6%" },
        { label: "Trade", value: 20, color: "#4BCBEB", trend: "Stable" },
        { label: "Resources", value: 20, color: "#1BCFB4", trend: "↑ 3%" },
      ],
    },
  },
};

// -----------------------------------------------------------------------------
// VISUAL PRIMITIVES
// -----------------------------------------------------------------------------

function DonutChart({ data, size = 100, strokeWidth = 15 }: { data: Segment[]; size?: number; strokeWidth?: number }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#EEF0F4"
        strokeWidth={strokeWidth}
      />
      {data.map((item) => {
        const length = (item.value / 100) * circumference;
        const element = (
          <circle
            key={item.label}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={item.color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${length} ${circumference}`}
            strokeDashoffset={-offset}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        );
        offset += length;
        return element;
      })}
    </svg>
  );
}

function Trend({ value }: { value: string }) {
  const positive = value.includes("↑") || value.includes("New") || value.includes("Expanding");
  const negative = value.includes("↓");
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : null;

  if (!Icon) return <span className="text-[10px] font-semibold text-slate-400">{value}</span>;

  return (
    <span className={cn("inline-flex items-center gap-0.5 text-[10px] font-bold", positive ? "text-[#159C86]" : "text-[#E77777]")}>
      <Icon className="h-3 w-3" strokeWidth={2.5} />
      {value.replace(/[↑↓]/g, "").trim()}
    </span>
  );
}

function SectionHeader({ title, icon: Icon }: { title: string; icon: ElementType }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-3">
      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-[#A05AFF]">
        <Icon className="h-3.5 w-3.5" strokeWidth={2.2} />
      </div>
      <h3 className="font-display text-[14px] font-bold tracking-tight text-slate-900">{title}</h3>
    </div>
  );
}

function MiniMetric({ value, label, trend }: { value: string; label: string; trend?: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
      <div className="flex items-end justify-between gap-2">
        <span className="font-display text-[19px] font-extrabold tracking-tight text-slate-950">{value}</span>
        {trend && <Trend value={trend} />}
      </div>
      <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">{label}</div>
    </div>
  );
}

function VisualCard({ title, icon: Icon, children, className }: { title: string; icon: ElementType; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]", className)}>
      <SectionHeader title={title} icon={Icon} />
      <div className="min-h-0 p-4">{children}</div>
    </section>
  );
}

// -----------------------------------------------------------------------------
// CANVAS BLOCKS
// -----------------------------------------------------------------------------

function Partners({ data }: { data: CanvasData }) {
  if (!data.partners.length) {
    return <EmptyState />;
  }

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="relative flex min-h-[190px] items-center justify-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_center,rgba(160,90,255,0.10),transparent_65%)]">
        <div className="absolute h-36 w-36 rounded-full border border-violet-100" />
        <div className="absolute h-24 w-24 rounded-full border border-violet-100" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-violet-300 bg-white shadow-[0_0_0_8px_rgba(160,90,255,0.07)]">
          <Network className="h-6 w-6 text-[#A05AFF]" />
        </div>
        {data.partners.slice(0, 3).map((partner, index) => {
          const positions = [
            "left-[10%] top-[18%]",
            "right-[9%] top-[18%]",
            "bottom-[11%] left-1/2 -translate-x-1/2",
          ];
          return (
            <div key={partner.name} className={cn("absolute w-[84px] text-center", positions[index])}>
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-violet-100 bg-white shadow-sm">
                {index === 0 ? <Link2 className="h-4 w-4 text-[#A05AFF]" /> : index === 1 ? <Building2 className="h-4 w-4 text-[#1BCFB4]" /> : <ShieldCheck className="h-4 w-4 text-[#4BCBEB]" />}
              </div>
              <div className="mt-1.5 truncate text-[10px] font-bold text-slate-700">{partner.name}</div>
              <Trend value={partner.change} />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MiniMetric value={`${data.partners.length}`} label="Verified relationships" />
        <MiniMetric value={`${data.partners.filter((p) => p.change === "New" || p.change === "Expanding").length}`} label="Active changes" />
      </div>
    </div>
  );
}

function Activities({ data }: { data: CanvasData }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {data.activities.map(({ icon: Icon, label }) => (
        <div key={label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center transition-transform duration-200 hover:-translate-y-0.5">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#A05AFF] shadow-sm ring-1 ring-slate-100">
            <Icon className="h-4 w-4" strokeWidth={2.1} />
          </div>
          <div className="mt-2 line-clamp-2 text-[10px] font-bold leading-tight text-slate-700">{label}</div>
        </div>
      ))}
    </div>
  );
}

function Resources({ data }: { data: CanvasData }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {data.resources.map((resource) => (
        <div key={resource.label} className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
          <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">{resource.label}</div>
          <div className="mt-1 font-display text-[18px] font-extrabold tracking-tight text-slate-950">{resource.value}</div>
          <div className="mt-1"><Trend value={resource.trend} /></div>
          <div className="mt-3 flex h-1.5 items-end gap-0.5">
            {[35, 48, 57, 70, 82].map((height) => (
              <span key={height} className="flex-1 rounded-full bg-violet-200" style={{ height: `${Math.max(25, height - (resource.label.length % 3) * 6)}%` }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ValueProposition({ data }: { data: CanvasData }) {
  return (
    <div className="flex h-full flex-col justify-between gap-5">
      <div>
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-[#8B45F5]">
          <Sparkles className="h-3 w-3" /> Core promise
        </div>
        <h2 className="max-w-[290px] font-display text-[24px] font-extrabold leading-[1.05] tracking-[-0.035em] text-slate-950">
          {data.valueProps.headline}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {data.valueProps.capabilities.map((capability) => (
          <div key={capability} className="rounded-xl border border-violet-100 bg-violet-50/55 px-3 py-3">
            <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#A05AFF] shadow-sm">
              <Target className="h-3.5 w-3.5" strokeWidth={2.2} />
            </div>
            <div className="text-[10px] font-bold leading-tight text-slate-700">{capability}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Relationships({ data }: { data: CanvasData }) {
  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">{data.relationships.label}</div>
          <div className="mt-1 font-display text-[30px] font-extrabold tracking-tight text-slate-950">{data.relationships.metric}</div>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-50 text-[#A05AFF]">
          <RefreshCw className="h-5 w-5" strokeWidth={2.2} />
        </div>
      </div>
      <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
        <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-violet-500">Relationship signal</div>
        <div className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-700">{data.relationships.insight}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MiniMetric value="B2B" label="Contract model" />
        <MiniMetric value="92%" label="Account coverage" />
      </div>
    </div>
  );
}

function Channels({ data }: { data: CanvasData }) {
  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">{data.channels.label}</div>
          <div className="mt-1 font-display text-[30px] font-extrabold tracking-tight text-slate-950">{data.channels.metric}</div>
        </div>
        <Globe2 className="h-6 w-6 text-[#4BCBEB]" strokeWidth={2} />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <span>Channel mix</span>
          <span>{data.channels.mix.length} routes</span>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
          {data.channels.mix.map((item, index) => (
            <div
              key={item.label}
              className={cn("h-full transition-all duration-500", index === 0 ? "bg-[#A05AFF]" : index === 1 ? "bg-[#4BCBEB]" : "bg-[#1BCFB4]")}
              style={{ width: `${item.pct}%` }}
            />
          ))}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {data.channels.mix.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5 text-[9px] font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              <span className="truncate">{item.label}</span>
              <span className="ml-auto text-slate-700">{item.pct}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Segments({ data }: { data: CanvasData }) {
  return (
    <div className="flex h-full items-center gap-5">
      <div className="relative shrink-0">
        <DonutChart data={data.segments} size={118} strokeWidth={16} />
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[18px] font-extrabold text-slate-950">{Math.max(...data.segments.map((segment) => segment.value))}%</span>
          <span className="text-[8px] font-bold uppercase tracking-[0.14em] text-slate-400">Largest</span>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-2.5">
        {data.segments.map((segment) => (
          <div key={segment.label} className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
            <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-slate-700">{segment.label}</span>
            <span className="text-[10px] font-bold text-slate-900">{segment.value}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Distribution({ data, totalLabel, accent }: { data: Segment[]; totalLabel: string; accent: "cost" | "revenue" }) {
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-6">
      <div className="relative shrink-0">
        <DonutChart data={data} size={122} strokeWidth={17} />
        <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="font-display text-[16px] font-extrabold tracking-tight text-slate-950">{totalLabel}</span>
          <span className="mt-1 text-[8px] font-bold uppercase tracking-[0.14em] text-slate-400">FY2023</span>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        {data.map((segment) => (
          <div key={segment.label}>
            <div className="mb-1 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                <span className="truncate text-[10px] font-semibold text-slate-700">{segment.label}</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-900">
                {segment.value}%
                <Trend value={segment.trend} />
              </div>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className={cn("h-full rounded-full", accent === "revenue" ? "bg-[#A05AFF]" : "bg-[#4BCBEB]")} style={{ width: `${segment.value}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RevenueTrend({ history }: { history: number[] }) {
  const max = Math.max(...history);
  const min = Math.min(...history);
  const range = Math.max(0.1, max - min);

  return (
    <div className="flex h-[112px] items-end gap-2 rounded-xl bg-slate-50/70 p-3">
      {history.map((value, index) => {
        const height = 28 + ((value - min) / range) * 58;
        return (
          <div key={`${value}-${index}`} className="flex h-full flex-1 flex-col justify-end gap-2">
            <div className="rounded-t-lg bg-gradient-to-t from-violet-300 to-violet-500" style={{ height: `${height}px` }} />
            <div className="text-center text-[8px] font-bold text-slate-400">{2021 + index}</div>
          </div>
        );
      })}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full min-h-[140px] flex-col items-center justify-center text-center">
      <SearchX className="h-5 w-5 text-slate-300" />
      <div className="mt-2 text-[11px] font-bold text-slate-500">Limited verified intelligence</div>
      <div className="mt-1 max-w-[190px] text-[10px] leading-relaxed text-slate-400">No source-backed information is currently available for this block.</div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// PAGE
// -----------------------------------------------------------------------------

export default function CanvasPage() {
  const [baseSlug, setBaseSlug] = useState("bureau-veritas");
  const [timeFilter, setTimeFilter] = useState("Last 90 Days");

  const comps = MOCK_COMPETITORS.filter((competitor) => CANVAS_DB[competitor.slug]);
  const baseData = CANVAS_DB[baseSlug] ?? CANVAS_DB["bureau-veritas"];
  const activeCompany = comps.find((competitor) => competitor.slug === baseSlug);

  return (
    <main className="flex h-full min-h-0 flex-col overflow-hidden bg-[#F7F8FB] font-sans text-slate-900">
      {/* Compact top bar */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="inline-flex shrink-0 items-center rounded-md border border-violet-100 bg-violet-50 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#8B45F5]">
            Canvas
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <h1 className="hidden truncate font-display text-[14px] font-extrabold tracking-tight text-slate-950 md:block">Business Model Canvas</h1>
          <div className="h-4 w-px bg-slate-200" />
          <select
            value={baseSlug}
            onChange={(event) => setBaseSlug(event.target.value)}
            aria-label="Select competitor"
            className="max-w-[180px] cursor-pointer bg-transparent py-1 text-[12px] font-bold text-slate-800 outline-none hover:text-[#8B45F5]"
          >
            {comps.map((competitor) => (
              <option key={competitor.slug} value={competitor.slug}>{competitor.name}</option>
            ))}
          </select>
          <span className="hidden text-[10px] font-semibold text-slate-300 sm:inline">LIVE MODEL</span>
          <select
            value={timeFilter}
            onChange={(event) => setTimeFilter(event.target.value)}
            aria-label="Select time period"
            className="hidden cursor-pointer border-l border-slate-200 bg-transparent py-1 pl-3 text-[11px] font-semibold text-slate-500 outline-none md:block"
          >
            {TIME_FILTERS.map((filter) => <option key={filter} value={filter}>{filter}</option>)}
          </select>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600 shadow-sm transition hover:bg-slate-50 sm:inline-flex">
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
          <button className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-3 text-[11px] font-bold text-white shadow-sm transition hover:opacity-90">
            <Download className="h-3.5 w-3.5" strokeWidth={2.5} />
            Export
          </button>
        </div>
      </header>

      {/* One-line strategic context */}
      <section className="grid shrink-0 grid-cols-1 border-b border-slate-200 bg-white md:grid-cols-3">
        <div className="flex min-w-0 items-center gap-2 border-b border-slate-100 px-5 py-2.5 md:border-b-0 md:border-r">
          <span className="shrink-0 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400">Differentiator</span>
          <span className="truncate text-[10px] font-semibold text-slate-700">{baseData.summary.diff}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 border-b border-slate-100 px-5 py-2.5 md:border-b-0 md:border-r">
          <span className="shrink-0 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400">Investment</span>
          <span className="truncate text-[10px] font-semibold text-slate-700">{baseData.summary.investing}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 px-5 py-2.5">
          <span className="shrink-0 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400">Revenue core</span>
          <span className="truncate text-[10px] font-semibold text-slate-700">{baseData.summary.revenue}</span>
        </div>
      </section>

      {/* Canvas workspace */}
      <section className="min-h-0 flex-1 overflow-auto p-4 lg:p-5">
        <div className="mx-auto flex min-h-[760px] max-w-[1600px] flex-col gap-3">
          <div className="flex shrink-0 items-center justify-between px-1">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-[18px] font-extrabold tracking-tight text-slate-950">{activeCompany?.name ?? "Competitor"}</h2>
                <span className="rounded-full bg-slate-100 px-2 py-1 text-[8px] font-bold uppercase tracking-[0.14em] text-slate-500">Business model</span>
              </div>
              <p className="mt-1 text-[10px] text-slate-400">How the company creates, delivers and captures value.</p>
            </div>
            <div className="hidden items-center gap-2 text-[9px] font-semibold text-slate-400 sm:flex">
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#1BCFB4]" /> Active movement</span>
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-violet-400" /> Core model</span>
            </div>
          </div>

          {/* Main Business Model Canvas */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-10 lg:grid-rows-[minmax(360px,1.55fr)_minmax(230px,0.95fr)]">
            {/* Key Partners */}
            <VisualCard title="Key Partners" icon={Link2} className="lg:col-span-2">
              <Partners data={baseData} />
            </VisualCard>

            {/* Key Activities + Key Resources */}
            <div className="grid min-w-0 gap-3 lg:col-span-2 lg:grid-rows-2">
              <VisualCard title="Key Activities" icon={Activity}>
                <Activities data={baseData} />
              </VisualCard>
              <VisualCard title="Key Resources" icon={Building2}>
                <Resources data={baseData} />
              </VisualCard>
            </div>

            {/* Value Proposition */}
            <VisualCard title="Value Propositions" icon={Sparkles} className="lg:col-span-2">
              <ValueProposition data={baseData} />
            </VisualCard>

            {/* Customer Relationships + Channels */}
            <div className="grid min-w-0 gap-3 lg:col-span-2 lg:grid-rows-2">
              <VisualCard title="Customer Relationships" icon={RefreshCw}>
                <Relationships data={baseData} />
              </VisualCard>
              <VisualCard title="Channels" icon={Globe2}>
                <Channels data={baseData} />
              </VisualCard>
            </div>

            {/* Customer Segments */}
            <VisualCard title="Customer Segments" icon={Users} className="lg:col-span-2">
              <Segments data={baseData} />
            </VisualCard>

            {/* Cost Structure */}
            <VisualCard title="Cost Structure" icon={CircleDollarSign} className="lg:col-span-5">
              <div className="grid items-center gap-5 lg:grid-cols-[1fr_1.25fr]">
                <Distribution data={baseData.costs} totalLabel="Cost mix" accent="cost" />
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Cost movement</span>
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#159C86]"><ArrowUpRight className="h-3 w-3" /> Digital R&D +18%</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {baseData.costs.map((item) => (
                      <div key={item.label} className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-slate-100">
                        <div className="truncate text-[9px] font-semibold text-slate-500">{item.label}</div>
                        <div className="mt-1 font-display text-[14px] font-extrabold text-slate-950">{item.value}%</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </VisualCard>

            {/* Revenue Streams */}
            <VisualCard title="Revenue Streams" icon={CircleDollarSign} className="lg:col-span-5">
              <div className="grid items-center gap-5 lg:grid-cols-[1.1fr_0.9fr]">
                <Distribution data={baseData.revenue.breakdown} totalLabel={baseData.revenue.total} accent="revenue" />
                <div className="space-y-3">
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Revenue trend</div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="font-display text-[22px] font-extrabold text-slate-950">{baseData.revenue.total}</span>
                        <Trend value={baseData.revenue.trend} />
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">Current view</div>
                  </div>
                  <RevenueTrend history={baseData.revenue.history} />
                </div>
              </div>
            </VisualCard>
          </div>
        </div>
      </section>
    </main>
  );
}
