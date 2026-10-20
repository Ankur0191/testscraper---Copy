import type { Competitor } from "@/lib/competitors/types";
import { cn } from "@/lib/utils";

type Props = { competitor: Competitor };

type PillStatus = "configured" | "not_configured";

function StatusPill({ label, status }: { label: string; status: PillStatus }) {
  return (
    <div className={cn(
      "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border",
      status === "configured"
        ? "bg-[#1BCFB4]/10 text-[#1BCFB4] border-[#1BCFB4]/20"
        : "bg-gray-50 text-gray-400 border-gray-200"
    )}>
      <div className={cn("w-1.5 h-1.5 rounded-full", status === "configured" ? "bg-[#1BCFB4]" : "bg-gray-300")} />
      {label}
      <span className="opacity-60">{status === "configured" ? "· Configured" : "· Not configured"}</span>
    </div>
  );
}

export default function DataSourceStatus({ competitor }: Props) {
  const gov = competitor.scrapingUrls?.governance;
  const news = competitor.scrapingUrls?.news;
  const li = competitor.scrapingUrls?.linkedin;

  const isGovConfigured = !!(gov && (gov.boardUrls.length > 0 || gov.executiveUrls.length > 0));
  const isNewsConfigured = !!(news && (news.newsUrls.length > 0));
  const isLiConfigured = !!(li && li.companyUrl);

  return (
    <div className="bg-gray-50 border-b border-gray-200 px-6 lg:px-10 py-2.5 flex items-center gap-3 flex-wrap shrink-0">
      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mr-1">Data Sources</span>
      <StatusPill label="Governance" status={isGovConfigured ? "configured" : "not_configured"} />
      <StatusPill label="News" status={isNewsConfigured ? "configured" : "not_configured"} />
      <StatusPill label="LinkedIn" status={isLiConfigured ? "configured" : "not_configured"} />
    </div>
  );
}
