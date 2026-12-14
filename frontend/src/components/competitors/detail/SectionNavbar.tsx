"use client";

import {useResearch} from "@/components/layout/Research";
import {useRouter} from "next/navigation";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "governance", label: "Governance" },
  { id: "news", label: "News" },
  { id: "ma", label: "M&A" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "social", label: "Social" },
  { id: "hiring", label: "Hiring" },
  { id: "technology", label: "Technology" },
  { id: "expansion", label: "Expansion" },
  { id: "financials", label: "Financials" },
  { id: "reports", label: "Reports" },
];

type Props = {
  activeSection: string;
  slug:string;
};

export default function SectionNavbar({ activeSection, slug }: Props) {
  const router = useRouter();
  const {companies} = useResearch();
  const handleNav = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav
      aria-label="Competitor sections"
      className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white shadow-[0_2px_5px_rgba(15,23,42,0.025)]"
    >
      <div className="scrollbar-hide flex h-12 items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-10">
        {companies.some(c=>c.slug===slug) && (
          <select aria-label="Switch company, keep current section" value={slug}
            className="max-w-40 shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800"
            onChange={e=>router.push("/competitors/"+encodeURIComponent(e.target.value)+"?section="+encodeURIComponent(activeSection))}>
            {companies.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}
          </select>
        )}
        {SECTIONS.map(section => (
          <button
            key={section.id}
            type="button"
            onClick={() => handleNav(section.id)}
            aria-current={activeSection === section.id ? "location" : undefined}
            className={cn(
              "relative inline-flex h-full shrink-0 items-center px-3 text-[12px] font-semibold whitespace-nowrap transition-colors sm:px-4 sm:text-[13px]",
              activeSection === section.id ? "text-blue-700" : "text-slate-500 hover:text-slate-900",
            )}
          >
            {section.label}
            <span
              className={cn(
                "absolute inset-x-3 bottom-0 h-[2px] rounded-t-full transition-colors sm:inset-x-4",
                activeSection === section.id ? "bg-blue-600" : "bg-transparent",
              )}
            />
          </button>
        ))}
      </div>
    </nav>
  );
}
