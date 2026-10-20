"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type CollapsibleSectionProps = {
  id: string;
  title: string;
  subtitle?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  headerRight?: React.ReactNode;
  themeClass?: string;
};

export function CollapsibleSection({
  id,
  title,
  subtitle,
  isOpen,
  onToggle,
  children,
  headerRight,
  themeClass = "bg-white border-gray-200",
}: CollapsibleSectionProps) {
  return (
    <section id={id} className={cn("w-full rounded-xl border transition-colors duration-300 shadow-sm", themeClass)}>

      {/* ── Header ── */}
      <div
        className={cn(
          "flex items-center justify-between cursor-pointer group px-6 transition-all select-none",
          isOpen ? "pt-4 pb-3 border-b border-black/5" : "py-3.5"
        )}
        onClick={onToggle}
      >
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-[18px] font-extrabold text-gray-900 tracking-tight leading-none group-hover:opacity-75 transition-opacity whitespace-nowrap">
            {title}
          </h2>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
          {subtitle && (
            <p className="text-[12px] font-medium text-gray-500 hidden md:block truncate">
              {subtitle}
            </p>
          )}
        </div>

        <button
          className="ml-4 p-1.5 rounded-full hover:bg-black/5 text-gray-400 group-hover:text-gray-600 transition-colors shrink-0"
          aria-label={isOpen ? "Collapse section" : "Expand section"}
          onClick={e => { e.stopPropagation(); onToggle(); }}
        >
          <ChevronDown className={cn("w-4 h-4 transition-transform duration-300", isOpen && "rotate-180")} />
        </button>
      </div>

      {/* ── Content ── */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="px-6 pt-4 pb-5">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
