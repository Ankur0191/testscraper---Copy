"use client";
import { useAssessments } from "@/lib/ai/decisions";
type Alert = {
  id: string;
  title: string;
  summary?: string | null;
  created_at: string;
  pillar: string;
};
export function useAlertLabels(items: Alert[]) {
  return useAssessments(
    "alerts",
    items.map((item) => ({
      id: item.id,
      title: item.title,
      detail: [item.pillar, "Received " + item.created_at, item.summary].join(
        " · ",
      ),
    })),
  );
}
export function AlertAssessment({
  feed,
  id,
}: {
  feed: ReturnType<typeof useAlertLabels>;
  id: string;
}) {
  const value = feed.labels[id];
  if (!value)
    return feed.error ? (
      <button
        type="button"
        title={feed.error}
        className="text-xs text-slate-500 underline"
        onClick={feed.retry}
      >
        Retry AI labels
      </button>
    ) : (
      <span className="text-xs text-slate-500">Assessing…</span>
    );
  return (
    <details className="text-xs">
      <summary
        className={
          "cursor-pointer rounded px-2 py-1 font-bold " +
          (value.label === "Critical"
            ? "bg-red-100 text-red-900"
            : value.label === "Watch"
              ? "bg-amber-100 text-amber-900"
              : "bg-blue-50 text-blue-900")
        }
      >
        AI · {value.label}
      </summary>
      <p className="py-2 text-slate-600">{value.reason}</p>
    </details>
  );
}
