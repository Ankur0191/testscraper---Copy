"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ExternalLink,
  X,
} from "lucide-react";
import { useAssessments, type Assessment } from "@/lib/ai/decisions";
import { useOrgContext } from "@/lib/context/OrgContext";
import type { IntelligenceNotificationRow as Alert } from "@/lib/supabase/types";
import css from "./AlertAssessment.module.css";

function field(item: Alert, key: string) {
  const payload = item.payload;
  const value =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload[key]
      : null;
  return typeof value === "string" ? value.trim() : "";
}
function source(item: Alert) {
  try {
    const url = new URL(item.source_url || "");
    return ["https:", "http:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}
function articleText(item: Alert) {
  return (
    field(item, "article_text") ||
    field(item, "full_text") ||
    item.summary ||
    ""
  );
}
export function useAlertLabels(items: Alert[]) {
  const saved: Record<string, Assessment> = {};
  const pending = items.filter((item) => {
    const p = item.payload;
    const a =
      p && typeof p === "object" && !Array.isArray(p) ? p.ai_assessment : null;
    if (
      a &&
      typeof a === "object" &&
      !Array.isArray(a) &&
      typeof a.label === "string" &&
      typeof a.reason === "string" &&
      typeof a.urgent === "boolean"
    ) {
      saved[item.id] = { label: a.label, reason: a.reason, urgent: a.urgent };
      return false;
    }
    return true;
  });
  const feed = useAssessments(
    "alerts",
    pending.map((item) => ({
      id: item.id,
      title: item.title,
      detail: [
        field(item, "company_name"),
        field(item, "published_at") &&
          "Published " + field(item, "published_at"),
        "Received " + item.created_at,
        item.summary || articleText(item),
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  );
  return { ...feed, labels: { ...feed.labels, ...saved } };
}
export function alertTone(value?: Assessment) {
  return value?.urgent ? css.urgent : "";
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
      <span className="text-xs text-slate-500">Classifying…</span>
    );
  return (
    <span
      title={"OpenAI · " + value.reason}
      className="inline-flex flex-wrap items-center gap-2 text-[11px] font-bold"
    >
      <span className="rounded-md bg-blue-50 px-2 py-1 text-blue-800">
        {value.label}
      </span>
      {value.urgent && (
        <span className="rounded-md bg-red-700 px-2 py-1 text-white">
          Urgent
        </span>
      )}
    </span>
  );
}

type Entry = {
  title: string;
  url: string;
  action?: string;
  detail?: string;
  watching?: boolean;
  alertId?: string;
};
type Saved = Record<string, Entry>;
export function useAlertReader(markRead: (id: string) => unknown) {
  const { organizationId, userId } = useOrgContext();
  const key =
    organizationId && userId ? "morning:" + organizationId + ":" + userId : "";
  const [saved, setSaved] = useState<Saved>({});
  const [item, setItem] = useState<Alert | null>(null);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    function sync() {
      try {
        setSaved(JSON.parse(localStorage.getItem(key) || "{}"));
      } catch {
        setSaved({});
      }
    }
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("rm-watchlist", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("rm-watchlist", sync);
    };
  }, [key]);
  function read(alert: Alert) {
    setItem(alert);
    if (alert.is_new) void markRead(alert.id);
  }
  function watch(alert: Alert, assessment?: Assessment) {
    const url = source(alert)
      ? alert.source_url!
      : "/saved#alert-" + encodeURIComponent(alert.id);
    const watching = !!saved[url]?.watching;
    return (
      <>
        <button
          className={css.button}
          type="button"
          disabled={!key || organizationId !== alert.organization_id}
          aria-pressed={watching}
          onClick={() => {
            try {
              const entries: Saved = JSON.parse(
                localStorage.getItem(key) || "{}",
              );
              const existing = entries[url];
              if (existing?.watching) {
                if (existing.action)
                  entries[url] = { ...existing, watching: false };
                else delete entries[url];
              } else {
                entries[url] = {
                  ...existing,
                  url,
                  title: alert.title,
                  alertId: alert.id,
                  watching: true,
                  detail: [
                    field(alert, "company_name"),
                    assessment?.label,
                    field(alert, "published_at") || alert.created_at,
                    articleText(alert).slice(0, 2500),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                };
              }
              localStorage.setItem(key, JSON.stringify(entries));
              setSaved(entries);
              setFailed("");
              window.dispatchEvent(new Event("rm-watchlist"));
            } catch {
              setFailed(alert.id);
            }
          }}
        >
          {watching ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
          {watching ? "Saved to watchlist" : "Save to watchlist"}
        </button>
        {failed === alert.id && (
          <span role="alert" className="text-xs text-red-800">
            Could not update this device’s watchlist.
          </span>
        )}
      </>
    );
  }
  function actions(alert: Alert, assessment?: Assessment) {
    return (
      <>
        <button type="button" className={css.read} onClick={() => read(alert)}>
          <BookOpen size={14} />
          Read in RivalMap
        </button>
        {watch(alert, assessment)}
        {source(alert) && (
          <a
            className={css.button}
            href={source(alert)!.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (alert.is_new) void markRead(alert.id);
            }}
          >
            Source <ExternalLink size={13} />
          </a>
        )}
      </>
    );
  }
  function reader(feed: ReturnType<typeof useAlertLabels>, company?: string) {
    return item ? (
      <Reader
        item={item}
        company={company}
        assessment={feed.labels[item.id]}
        close={() => setItem(null)}
      >
        {watch(item, feed.labels[item.id])}
      </Reader>
    ) : null;
  }
  return { read, actions, reader, item };
}

function Reader({
  item,
  company,
  assessment,
  close,
  children,
}: {
  item: Alert;
  company?: string;
  assessment?: Assessment;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const url = source(item);
  const text = articleText(item);
  return (
    <dialog
      ref={ref}
      aria-label="Read alert in RivalMap"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className={css.reader}
    >
      <div className="p-5 sm:p-8">
        <div className="flex items-center justify-between gap-2 text-sm font-bold text-blue-700">
          {company || field(item, "company_name") || "RivalMap"}
          {assessment && " · " + assessment.label}
          {assessment?.urgent && (
            <span className="rounded bg-red-700 px-2 py-1 text-white">
              Urgent
            </span>
          )}
          <button
            type="button"
            aria-label="Close reader"
            onClick={close}
            className="ml-auto rounded-lg bg-slate-100 p-2 text-slate-700"
          >
            <X size={18} />
          </button>
        </div>
        <h2 className="my-4 text-2xl font-extrabold leading-tight">
          {item.title}
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
          Received {new Date(item.created_at).toLocaleString()}
          {url ? (
            <a
              className="inline-flex items-center gap-1 font-bold text-blue-700"
              href={url.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {url.hostname}
              <ExternalLink size={14} />
            </a>
          ) : (
            "No source link available"
          )}
        </div>
        <p className="my-6 whitespace-pre-line text-base leading-7 text-slate-800">
          {text || "Only the headline is available for this alert."}
        </p>
        {text && text === item.summary && (
          <p className="mb-4 text-sm text-slate-500">
            RivalMap summary
            {url ? " · See the source for the full publication." : ""}
          </p>
        )}
        {assessment && (
          <p className="mb-5 rounded-xl bg-slate-50 p-4 text-sm leading-6">
            <b>AI assessment</b> · {assessment.reason}
          </p>
        )}
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          {children}
          {url && (
            <a
              className={css.button}
              href={url.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              Original source <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>
    </dialog>
  );
}
