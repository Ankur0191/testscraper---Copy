import type { Competitor } from "@/lib/competitors/types";
import type { CompetitorIntelligence } from "@/lib/intelligence/types";
import IntelligenceItem from "@/components/intel/IntelligenceItem";
import Link from "next/link";

type Props = {
  competitor: Competitor;
  intelligence: CompetitorIntelligence;
};

export default function OverviewSection({ competitor, intelligence }: Props) {
  const { signals, governance } = intelligence;

  const totalSignals = signals.length;
  const recentSignal = signals[0];
  const topType = recentSignal?.type ?? "—";
  const recentDate = recentSignal?.date ?? "—";
  const mostActivePillar = signals.length > 0
    ? Object.entries(signals.reduce<Record<string, number>>((acc, s) => {
        acc[s.pillar ?? s.type] = (acc[s.pillar ?? s.type] ?? 0) + 1;
        return acc;
      }, {})).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"
    : "—";

  const top3 = signals.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Signal summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Signals", value: String(totalSignals) },
          { label: "Latest Type", value: topType },
          { label: "Most Active Pillar", value: mostActivePillar },
          { label: "Latest Signal", value: recentDate },
        ].map(card => (
          <div key={card.label} className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
            <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{card.label}</div>
            <div className="text-[14px] font-extrabold text-gray-900 truncate">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Recent signals */}
      {top3.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Recent Signals</h3>
          </div>
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            {top3.map(item => <IntelligenceItem key={item.id} item={item} />)}
          </div>
        </div>
      )}

      {/* Governance snapshot */}
      {governance && (
        <div>
          <h3 className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-2">Governance Snapshot</h3>
          <div className="flex items-center gap-4 flex-wrap text-[13px] font-semibold text-gray-700">
            <span><strong className="font-extrabold">{governance.metrics.boardCount}</strong> Board Members</span>
            <span className="w-px h-4 bg-gray-200" />
            <span><strong className="font-extrabold">{governance.metrics.executiveCount}</strong> Executives</span>
            <span className="w-px h-4 bg-gray-200" />
            <span>Largest Shareholder: <strong className="font-extrabold">{governance.metrics.largestShareholder}</strong></span>
          </div>
        </div>
      )}
    </div>
  );
}
