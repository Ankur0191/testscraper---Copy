/**
 * Technology Intelligence Hub — shows ALL tech detections across all assets.
 * Temporarily: no organization_id filter — fetches everything in the table.
 * Groups by hostname (asset) with all detection columns shown.
 */

"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { fetchAllTechnologyData } from "../actions";
import type {
  TechnologyAssetRow,
  TechnologyDetectionRow,
  TechnologyObservationRow,
} from "@/lib/supabase/types";
import {
  Cpu, Globe, ChevronDown, ChevronUp, Search,
  RefreshCw, TrendingUp, TrendingDown, Zap, Shield, Server, Code, BarChart3, Database, ShoppingCart
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TechnologyNotificationFeed } from "@/components/notifications/NotificationCenter";

type DetectionWithMeta = TechnologyDetectionRow & {
  hostname: string;
  assetId: string;
  environment: string | null;
  observedAt: string;
};

type AssetGroup = {
  asset: TechnologyAssetRow;
  detections: DetectionWithMeta[];
  expanded: boolean;
};

const CAT_ICON: Record<string, React.ElementType> = {
  "JavaScript frameworks": Code,
  "Web frameworks":        Code,
  "CDN":                   Globe,
  "Analytics":             BarChart3,
  "Tag managers":          BarChart3,
  "Security":              Shield,
  "Server":                Server,
  "Database":              Database,
  "Ecommerce":             ShoppingCart,
  "Performance":           Zap,
};

const CAT_COLOR: Record<string, string> = {
  "JavaScript frameworks": "#A05AFF",
  "Web frameworks":        "#A05AFF",
  "CDN":                   "#4BCBEB",
  "Analytics":             "#F5A623",
  "Tag managers":          "#F5A623",
  "Security":              "#1BCFB4",
  "Server":                "#6366F1",
  "Database":              "#EF4444",
  "Ecommerce":             "#EC4899",
  "Performance":           "#10B981",
};

function getIcon(cat: string): React.ElementType { return CAT_ICON[cat] ?? Cpu; }
function getColor(cat: string): string { return CAT_COLOR[cat] ?? "#9ca3af"; }

function ConfBar({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const color = score >= 0.8 ? "#1BCFB4" : score >= 0.5 ? "#F5A623" : "#9ca3af";
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="text-[10px] font-bold tabular-nums" style={{ color }}>{pct}%</span>
    </div>
  );
}

function DetectionsTable({ dets }: { dets: DetectionWithMeta[] }) {
  const sorted = [...dets].sort((a, b) => b.confidence - a.confidence);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left min-w-[700px]">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            {["Technology", "Category", "Vendor", "Version", "Confidence", "Observed At"].map(h => (
              <th key={h} className="py-2.5 px-4 text-[10px] font-black text-gray-400 uppercase tracking-widest first:pl-5 whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(d => {
            const Icon = getIcon(d.category);
            const color = getColor(d.category);
            return (
              <tr key={d.id} className="border-b border-gray-100 hover:bg-[#A05AFF]/[0.02] transition-colors">
                <td className="py-3 pl-5 pr-4 align-middle">
                  <div className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color }} strokeWidth={2.5} />
                    <span className="text-[13px] font-semibold text-gray-900">{d.technology}</span>
                  </div>
                </td>
                <td className="py-3 px-4 align-middle">
                  <span className="text-[11px] font-semibold text-gray-500">{d.category}</span>
                </td>
                <td className="py-3 px-4 align-middle text-[12px] text-gray-500">
                  {d.vendor ?? "—"}
                </td>
                <td className="py-3 px-4 align-middle">
                  <span className="text-[12px] font-mono text-gray-400">{d.version ?? "—"}</span>
                </td>
                <td className="py-3 px-4 align-middle">
                  <ConfBar score={d.confidence} />
                </td>
                <td className="py-3 px-4 align-middle text-[12px] text-gray-400 whitespace-nowrap">
                  {new Date(d.observedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AssetSection({ group, onToggle }: { group: AssetGroup; onToggle: () => void }) {
  const categories = [...new Set(group.detections.map(d => d.category))];
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50/60 transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#A05AFF]/10 flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4 text-[#A05AFF]" />
          </div>
          <div>
            <h2 className="text-[15px] font-extrabold text-gray-900 font-mono">{group.asset.hostname}</h2>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[11px] font-semibold text-gray-400">
                {group.detections.length} technologies · {group.asset.asset_type}
              </span>
              {group.asset.environment && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-200 uppercase tracking-wider">
                  {group.asset.environment}
                </span>
              )}
              {group.asset.is_active && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 border border-emerald-200 uppercase tracking-wider">
                  Active
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex flex-wrap gap-1 justify-end max-w-[240px]">
            {categories.slice(0, 4).map(c => {
              const Icon = getIcon(c);
              return (
                <span key={c} className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 bg-gray-50 border border-gray-200 rounded px-1.5 py-0.5">
                  <Icon className="w-2.5 h-2.5" style={{ color: getColor(c) }} />
                  {c}
                </span>
              );
            })}
          </div>
          {group.expanded
            ? <ChevronUp className="w-5 h-5 text-gray-400 shrink-0" />
            : <ChevronDown className="w-5 h-5 text-gray-400 shrink-0" />}
        </div>
      </button>

      {group.expanded && (
        <div className="border-t border-gray-100">
          <DetectionsTable dets={group.detections} />
        </div>
      )}
    </div>
  );
}

export default function TechnologyPage() {
  const [groups, setGroups] = useState<AssetGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [expandedAssets, setExpandedAssets] = useState<Set<string>>(new Set());
  const load = async () => {
    setLoading(true);
    setError(null);

    console.log("=== [Technology] Starting Server Action fetch ===");
    try {
      const { assets, obs, dets } = await fetchAllTechnologyData();
      console.log("=== [Technology] Server Action response ===", { assetsLength: assets.length, obsLength: obs.length, detsLength: dets.length });
      
      if (assets.length === 0) {
        setGroups([]);
        setLoading(false);
        return;
      }

      const assetMap = new Map(assets.map(a => [a.id, a]));
      
      // latest observation id per asset
      const latestObsByAsset = new Map<string, string>();
      const obsToAsset = new Map<string, string>();
      for (const o of obs) {
        obsToAsset.set(o.id, o.asset_id);
        if (!latestObsByAsset.has(o.asset_id)) latestObsByAsset.set(o.asset_id, o.id);
      }
      const latestObsIds = new Set([...latestObsByAsset.values()]);
      
      // Keep only detections for latest observations
      const latestDets = dets.filter(d => latestObsIds.has(d.observation_id));

      const obsToObsRow = new Map(obs.map(o => [o.id, o]));
      const enriched: DetectionWithMeta[] = latestDets.map(d => {
        const assetId = obsToAsset.get(d.observation_id) ?? "";
        const asset = assetMap.get(assetId);
        const obsRow = obsToObsRow.get(d.observation_id);
        return {
          ...d,
          assetId,
          hostname: asset?.hostname ?? "unknown",
          environment: asset?.environment ?? null,
          observedAt: obsRow?.observed_at ?? "",
        };
      });

      // 5. Group by asset
      const grouped = new Map<string, DetectionWithMeta[]>();
      for (const d of enriched) {
        if (!grouped.has(d.assetId)) grouped.set(d.assetId, []);
        grouped.get(d.assetId)!.push(d);
      }

      const assetGroups: AssetGroup[] = assets
        .filter(a => grouped.has(a.id))
        .map(a => ({
          asset: a,
          detections: grouped.get(a.id) ?? [],
          expanded: false,
        }));

      setGroups(assetGroups);
      setExpandedAssets(new Set(assets.map(a => a.id)));
    } catch (err: unknown) {
      console.log("=== [Technology] Server Action error ===", err);
      if (err instanceof Error) {
        setError(err.message || "Failed to fetch technology data");
      } else {
        setError("Failed to fetch technology data");
      }
    }
    
    setLoading(false);
  };

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(initialLoad);
  }, []);

  const filteredGroups = useMemo<AssetGroup[]>(() => {
    if (!search.trim()) return groups;
    const q = search.toLowerCase();
    return groups
      .map(g => ({
        ...g,
        detections: g.detections.filter(d =>
          (d.technology + " " + d.category + " " + (d.vendor ?? "") + " " + g.asset.hostname).toLowerCase().includes(q)
        ),
      }))
      .filter(g => g.detections.length > 0 || g.asset.hostname.toLowerCase().includes(q));
  }, [groups, search]);

  const totalTech = new Set(groups.flatMap(g => g.detections.map(d => d.technology))).size;
  const totalAssets = groups.length;
  const categoryCounts = groups.flatMap(g => g.detections.map(d => d.category))
    .reduce((acc, c) => { acc[c] = (acc[c] ?? 0) + 1; return acc; }, {} as Record<string, number>);
  const topCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

  const toggleAsset = (id: string) => {
    setExpandedAssets(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const renderGroups = filteredGroups.map(g => ({
    ...g,
    expanded: expandedAssets.has(g.asset.id),
  }));

  return (
    <div className="flex flex-col min-h-full bg-[#F0FAFB]">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 lg:px-10 py-6 shrink-0">
        <h1 className="text-[24px] font-extrabold text-gray-900 tracking-tight">Technology Intelligence</h1>
        <p className="text-[13px] font-semibold text-gray-500 mt-1">
          All detected technologies across monitored assets — grouped by hostname.
        </p>
      </div>

      <div className="flex-1 px-4 sm:px-6 lg:px-10 py-6 space-y-5">
        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-5 py-4">
            <p className="text-[28px] font-extrabold text-[#A05AFF] leading-tight">{totalTech}</p>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mt-0.5">Unique Technologies</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-5 py-4">
            <p className="text-[28px] font-extrabold text-[#1BCFB4] leading-tight">{totalAssets}</p>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mt-0.5">Monitored Assets</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-5 py-4">
            <p className="text-[16px] font-extrabold text-[#4BCBEB] leading-tight truncate">{topCategory}</p>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mt-0.5">Top Category</p>
          </div>
        </div>

        <TechnologyNotificationFeed />

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-full sm:min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search technologies, categories, hostnames…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-[13px] border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#A05AFF]/30"
            />
          </div>
          <button
            onClick={() => setExpandedAssets(new Set(groups.map(g => g.asset.id)))}
            className="px-3 py-2 text-[12px] font-bold text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 bg-white"
          >Expand All</button>
          <button
            onClick={() => setExpandedAssets(new Set())}
            className="px-3 py-2 text-[12px] font-bold text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 bg-white"
          >Collapse All</button>
          <button onClick={load}
            className="p-2 border border-gray-200 rounded-lg text-gray-400 hover:text-[#A05AFF] bg-white">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-[#A05AFF] border-t-transparent rounded-full animate-spin" />
              <p className="text-[13px] font-semibold text-gray-400">Fetching technology stack data…</p>
            </div>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-red-200 p-8 text-center">
            <p className="text-[14px] font-extrabold text-gray-700 mb-1">Failed to load</p>
            <p className="text-[12px] text-red-500">{error}</p>
          </div>
        ) : renderGroups.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-16 text-center">
            <Cpu className="w-8 h-8 text-gray-200 mx-auto mb-3" />
            <p className="text-[14px] font-extrabold text-gray-700">No technology data found</p>
            <p className="text-[12px] text-gray-400 mt-1">No active assets with detections in the database.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {renderGroups.map(group => (
              <AssetSection
                key={group.asset.id}
                group={group}
                onToggle={() => toggleAsset(group.asset.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
