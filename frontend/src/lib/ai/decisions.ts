"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useOrgContext } from "@/lib/context/OrgContext";

export type Evidence = { title: string; detail: string };
export type Creativity = "focused" | "balanced" | "exploratory";
export type Assessment = { label: string; reason: string; urgent?: boolean };
export async function assist<T>(
  organization_id: string,
  task: string,
  items: Evidence[],
  creativity: Creativity = "balanced",
): Promise<T> {
  const base = process.env.NEXT_PUBLIC_RIVALMAP_AI_API_URL?.trim().replace(
    /\/+$/,
    "",
  );
  if (!base) throw new Error("RivalMap AI is not configured.");
  const { data } = await createClient().auth.getSession();
  if (!data.session) throw new Error("Please sign in again.");
  const result = await fetch(base + "/briefings/assist", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + data.session.access_token,
    },
    body: JSON.stringify({
      organization_id,
      task,
      creativity,
      items: items.map((i) => ({
        ...(task === "alerts" && "id" in i ? { id: i.id } : {}),
        title: i.title.slice(0, 300),
        detail: i.detail.slice(0, 1500),
      })),
    }),
    signal: AbortSignal.timeout(140000),
  });
  const json = await result.json().catch(() => null);
  if (!result.ok || !json)
    throw new Error(
      typeof json?.detail === "string"
        ? json.detail
        : "RivalMap AI is unavailable. Please retry.",
    );
  return json;
}

const pending = new Map<string, Promise<{ labels: Assessment[] }>>();
type Labeled = Evidence & { id: string };
export function useAssessments(task: "alerts" | "ratios", items: Labeled[]) {
  const { organizationId, userId } = useOrgContext();
  const key = JSON.stringify([organizationId, userId, task, items]);
  const [state, setState] = useState<{
    key: string;
    labels: Record<string, Assessment>;
    error?: string;
    done?: boolean;
  }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!organizationId || !userId || !items.length) return;
    let stopped = false;
    const scope = (task === "alerts" ? "rm:v3:" : "rm:v2:") + organizationId + ":" + userId + ":" + task;
    const labels: Record<string, Assessment> = {};
    const fingerprint = (item: Labeled) =>
      JSON.stringify([item.title, item.detail]);
    const missing = items.filter((item) => {
      try {
        const saved = JSON.parse(
          sessionStorage.getItem(scope + ":" + item.id) || "null",
        );
        if (
          saved?.evidence === fingerprint(item) &&
          saved.expires > Date.now()
        ) {
          labels[item.id] = saved.result;
          return false;
        }
      } catch {}
      return true;
    });
    async function load(org: string) {
      setState({ key, labels: { ...labels } });
      try {
        for (let start = 0; start < missing.length; start += 20) {
          if (stopped) return;
          const batch = missing.slice(start, start + 20);
          const request = scope + JSON.stringify(batch);
          let promise = pending.get(request);
          if (!promise) {
            promise = assist<{ labels: Assessment[] }>(
              org,
              task,
              batch,
            ).finally(() => pending.delete(request));
            pending.set(request, promise);
          }
          const data = await promise;
          if (
            data.labels?.length !== batch.length ||
            (task === "alerts" &&
              data.labels.some((item) => typeof item.urgent !== "boolean"))
          )
            throw new Error("Incomplete AI response.");
          batch.forEach((item, i) => {
            const result = data.labels[i];
            labels[item.id] = result;
            try {
              sessionStorage.setItem(
                scope + ":" + item.id,
                JSON.stringify({
                  result,
                  evidence: fingerprint(item),
                  expires: Date.now() + 3600000,
                }),
              );
            } catch {}
          });
          if (!stopped) setState({ key, labels: { ...labels } });
        }
        if (!stopped) setState({ key, labels, done: true });
      } catch (e) {
        if (!stopped)
          setState({
            key,
            labels,
            error: e instanceof Error ? e.message : "AI unavailable.",
          });
      }
    }
    const timer = setTimeout(() => void load(organizationId), 250);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // The serialized key tracks content, including changes under the same record ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, organizationId, userId, task, retry]);
  const current = state?.key === key ? state : null;
  return {
    labels: current?.labels ?? {},
    error: current?.error,
    loading: !!items.length && !current?.error && !current?.done,
    retry: () => setRetry((n) => n + 1),
  };
}
