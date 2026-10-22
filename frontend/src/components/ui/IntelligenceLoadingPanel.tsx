import { Activity, Radar, Sparkles } from "lucide-react";

type Props = {
  title?: string;
  subtitle?: string;
  layout?: "panel" | "page";
  accent?: "violet" | "blue" | "teal";
};

const ACCENTS = {
  violet: {
    text: "text-violet-600",
    soft: "bg-violet-50",
    border: "border-violet-100",
    ring: "border-violet-300",
    bar: "bg-violet-500",
  },
  blue: {
    text: "text-blue-600",
    soft: "bg-blue-50",
    border: "border-blue-100",
    ring: "border-blue-300",
    bar: "bg-blue-500",
  },
  teal: {
    text: "text-teal-600",
    soft: "bg-teal-50",
    border: "border-teal-100",
    ring: "border-teal-300",
    bar: "bg-teal-500",
  },
} as const;

/** Branded, non-blocking loading state shared by route and intelligence panels. */
export default function IntelligenceLoadingPanel({
  title = "Synchronizing live intelligence",
  subtitle = "Preparing the latest signals, source evidence and competitive context.",
  layout = "panel",
  accent = "violet",
}: Props) {
  const color = ACCENTS[accent];

  if (layout === "page") {
    return (
      <main aria-busy="true" aria-live="polite" role="status" className="min-h-[70vh] bg-[#F0FAFB] px-4 py-8 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-[1440px]">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-r from-white via-violet-50/70 to-sky-50/80 px-5 py-6 sm:px-7">
              <div className={`absolute -right-10 -top-14 h-44 w-44 rounded-full border ${color.border}`} />
              <div className={`absolute right-8 top-5 h-24 w-24 rounded-full border ${color.border}`} />
              <div className="relative flex items-center gap-4">
                <div className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${color.soft} ${color.text}`}>
                  <span className={`absolute inset-0 rounded-2xl border ${color.ring} animate-pulse`} />
                  <Radar className="h-7 w-7 animate-pulse" />
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.15)]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`mb-1 inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] ${color.text}`}>
                    <Sparkles className="h-3 w-3" /> RivalMap live intelligence
                  </div>
                  <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{title}</h1>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">{subtitle}</p>
                </div>
              </div>
              <div className="relative mt-5 h-1 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full w-1/3 rounded-full ${color.bar} animate-[loading-sweep_1.8s_ease-in-out_infinite]`} />
              </div>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-7">
              {["Signal activity", "Leadership changes", "Technology footprint"].map((label, index) => (
                <div key={label} className="rounded-xl border border-slate-100 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className={`h-8 w-8 rounded-lg ${color.soft} animate-pulse`} />
                    <span className="text-[11px] font-bold text-slate-500">{label}</span>
                  </div>
                  <div className="mt-4 h-6 w-1/3 rounded-md bg-slate-100 animate-pulse" />
                  <div className="mt-2 h-2 w-4/5 rounded-full bg-slate-50 animate-pulse" />
                  <div className="mt-4 space-y-2">
                    <div className="h-2 rounded-full bg-slate-50 animate-pulse" />
                    <div className="h-2 w-5/6 rounded-full bg-slate-50 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-3 px-5 pb-6 sm:px-7">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
                  <span className="h-9 w-9 shrink-0 rounded-lg bg-slate-50 animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-2/5 rounded-full bg-slate-100 animate-pulse" />
                    <div className="h-2 w-4/5 rounded-full bg-slate-50 animate-pulse" />
                  </div>
                  <span className="hidden h-6 w-20 rounded-full bg-slate-50 animate-pulse sm:block" />
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 flex items-center justify-center gap-2 text-[11px] font-medium text-slate-400">
            <Activity className="h-3.5 w-3.5" /> Keeping your workspace ready while fresh records arrive
          </p>
        </div>
      </main>
    );
  }

  return (
    <div aria-busy="true" aria-live="polite" role="status" className={`relative overflow-hidden rounded-2xl border ${color.border} bg-white p-5 sm:p-6`}>
      <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-slate-50">
        <div className={`h-full w-1/3 ${color.bar} animate-[loading-sweep_1.8s_ease-in-out_infinite]`} />
      </div>
      <div className="flex items-center gap-3">
        <div className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${color.soft} ${color.text}`}>
          <span className={`absolute inset-0 rounded-xl border ${color.ring} animate-pulse`} />
          <Radar className="h-5 w-5 animate-pulse" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-slate-900">{title}</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>
        </div>
        <Sparkles className={`hidden h-4 w-4 animate-pulse sm:block ${color.text}`} />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {[0, 1, 2].map((item) => (
          <div key={item} className={`rounded-lg border ${color.border} p-3`}>
            <div className="h-2 w-3/4 rounded-full bg-slate-100 animate-pulse" />
            <div className="mt-3 h-5 w-1/2 rounded-md bg-slate-100 animate-pulse" />
            <div className="mt-2 h-2 w-full rounded-full bg-slate-50 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
