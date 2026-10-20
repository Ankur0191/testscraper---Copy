"use client";

import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "overview",   label: "Overview" },
  { id: "governance", label: "Governance" },
  { id: "news",       label: "News" },
  { id: "ma",         label: "M&A" },
  { id: "linkedin",   label: "LinkedIn" },
  { id: "hiring",     label: "Hiring" },
  { id: "expansion",  label: "Expansion" },
  { id: "financials", label: "Financials" },
  { id: "reports",    label: "Reports" },
];

type Props = {
  activeSection: string;
};

export default function SectionNavbar({ activeSection }: Props) {
  const handleNav = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="sticky top-0 z-30 bg-white border-b border-gray-200 shrink-0">
      <div className="flex items-center overflow-x-auto scrollbar-hide px-6 lg:px-10 h-11">
        {SECTIONS.map(s => (
          <button
            key={s.id}
            onClick={() => handleNav(s.id)}
            className={cn(
              "shrink-0 px-4 h-full flex items-center text-[13px] cursor-pointer transition-colors whitespace-nowrap border-b-2",
              activeSection === s.id
                ? "border-[#A05AFF] text-[#A05AFF] font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800 font-semibold"
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
