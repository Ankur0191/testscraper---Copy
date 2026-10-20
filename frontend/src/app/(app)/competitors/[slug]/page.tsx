import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { competitorRepository } from "@/lib/competitors/repository";
import { getCompetitorIntelligence } from "@/lib/intelligence/getCompetitorIntelligence";
import CompetitorDetailClient from "@/components/competitors/detail/CompetitorDetailClient";

export default async function CompetitorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const competitor = competitorRepository.getBySlug(slug);
  if (!competitor) notFound();

  const intelligence = await getCompetitorIntelligence(competitor.id);

  return (
    <div className="min-h-full bg-[#F0FAFB] flex flex-col">
      {/* Back nav — server-rendered for fast paint */}
      <div className="bg-white border-b border-gray-200 px-6 lg:px-10 pt-5 pb-0 shrink-0">
        <Link
          href="/competitors"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-gray-500 hover:text-gray-800 transition-colors mb-4"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Competitors Index
        </Link>
      </div>

      {/* Full workspace — client island owns all interaction */}
      <CompetitorDetailClient
        competitor={competitor}
        initialIntelligence={intelligence}
      />
    </div>
  );
}
