"use client";

import { ArrowLeft, Loader2 } from "lucide-react";

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-100 ${className}`} />;
}

export default function FinancialProfileLoading() {
  return (
    <main
      className="min-h-full bg-[#F8F9FC] px-4 py-6 sm:px-6 lg:px-10"
      role="status"
      aria-live="polite"
      aria-label="Loading competitor financial profile"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <ArrowLeft className="h-3.5 w-3.5" />
          Financial Intelligence
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
              <div className="space-y-2">
                <Skeleton className="h-6 w-52 max-w-[65vw]" />
                <Skeleton className="h-3 w-40 max-w-[55vw]" />
              </div>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-violet-100 bg-violet-50 px-3 py-2 text-[11px] font-bold text-violet-700">
              <Loader2 className="h-4 w-4 animate-spin" />
              Opening competitor profile…
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="rounded-xl border border-slate-100 p-4">
                <Skeleton className="mb-4 h-3 w-20" />
                <Skeleton className="h-7 w-28 max-w-full" />
                <Skeleton className="mt-2 h-3 w-16" />
              </div>
            ))}
          </div>
        </section>

        <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <Skeleton className="mb-5 h-4 w-44" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <Skeleton className="mb-5 h-4 w-40" />
            <div className="space-y-4">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index}>
                  <div className="mb-2 flex justify-between gap-4">
                    <Skeleton className="h-3 w-32" />
                    <Skeleton className="h-3 w-12" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </section>
        </div>

        <p className="sr-only">Loading financial statements, peer comparisons and source details.</p>
      </div>
    </main>
  );
}
