"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { actionName, activeDelta, screenName, type Segment } from "@/lib/activity/events";

function collect(member: string, session: string, path: string) {
  let screen = screenName(path, location.hash);
  let visit = crypto.randomUUID();
  let last = performance.now();
  let lastInput = last;
  let focused = document.hasFocus() && !document.hidden;
  let active = 0;
  let counts: Record<string, number> = {};
  let lastScroll = -Infinity;
  let stopped = false;
  function tick() {
    const now = performance.now();
    if (focused) active += activeDelta(last, now, lastInput);
    last = now;
  }
  function input() {
    if (!focused) return;
    tick();
    lastInput = last;
  }
  function count(key: string) {
    if (!focused) return;
    input();
    counts[key] = Math.min(500, (counts[key] || 0) + 1);
  }
  async function deliver(segment: Segment, retry = true) {
    try {
      const response = await fetch("/api/activity", {
        method: "POST", keepalive: true, credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...segment, member }),
      });
      if (response.status < 500) return;
    } catch { /* Retry the same event ID on a transient network failure. */ }
    if (retry) window.setTimeout(() => { if (!stopped) void deliver(segment, false); }, 2500);
  }
  function flush() {
    tick();
    if (active < 200 && !Object.keys(counts).length) return;
    void deliver({ id: crypto.randomUUID(), visit_id: visit, session_id: session,
      screen, active_ms: Math.min(35000, Math.round(active)), actions: counts });
    active = 0;
    counts = {};
  }
  function pause() {
    flush();
    focused = false;
  }
  function sync() {
    if (document.hidden || !document.hasFocus()) return pause();
    if (!focused) lastInput = last = performance.now();
    focused = true;
  }
  function changeScreen() {
    const next = screenName(path, location.hash);
    if (next === screen) return;
    flush();
    screen = next;
    visit = crypto.randomUUID();
    input();
  }
  const controller = new AbortController();
  const opts = { signal: controller.signal, capture: true, passive: true };
  window.addEventListener("blur", pause, { signal: controller.signal });
  window.addEventListener("focus", sync, { signal: controller.signal });
  window.addEventListener("pagehide", pause, opts);
  window.addEventListener("pageshow", sync, opts);
  window.addEventListener("hashchange", changeScreen, opts);
  document.addEventListener("visibilitychange", sync, opts);
  document.addEventListener("keydown", input, opts);
  document.addEventListener("pointerdown", input, opts);
  document.addEventListener("click", event => {
    if (!(event.target instanceof Element) || !event.isTrusted) return;
    const target = event.target.closest('a,button,summary,[role="button"],[role="tab"]');
    if (target && !target.closest("[data-private]")) count(actionName(target));
  }, opts);
  document.addEventListener("change", event => {
    if (event.target instanceof HTMLInputElement && event.target.matches('input[type="search"], [aria-label^="Search"], [placeholder^="Search"]')) count("Search");
    if (event.target instanceof HTMLSelectElement)
      count(event.target.getAttribute("aria-label") === "Briefing reporting period" ? "Change period" : "Filter");
  }, opts);
  document.addEventListener("submit", event => {
    if (!event.submitter?.hasAttribute("data-activity")) count("Submit");
  }, opts);
  document.addEventListener("scroll", () => {
    if (performance.now() - lastScroll > 1200) count("Scroll");
    lastScroll = performance.now();
  }, opts);
  const timer = setInterval(() => { changeScreen(); flush(); }, 15000);
  return () => {
    controller.abort();
    clearInterval(timer);
    flush();
    stopped = true;
  };
}

export default function MemberActivity({ member }: { member: string }) {
  const path = usePathname();
  const key = "rm:share-activity:v1:" + member;
  const [session, setSession] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    const read = () => {
      let choice = null;
      try { choice = localStorage.getItem(key); } catch { /* Ask in this tab. */ }
      setOpen(!choice);
      setSession(choice === "yes" ? crypto.randomUUID() : "");
    };
    const storage = (event: StorageEvent) => { if (!event.key || event.key === key) read(); };
    read();
    window.addEventListener("storage", storage);
    window.addEventListener("rm:privacy", show);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("rm:privacy", show);
    };
  }, [key]);
  useEffect(() => {
    if (session) return collect(member, session, path);
  }, [member, session, path]);

  function choose(allow: boolean) {
    try { localStorage.setItem(key, allow ? "yes" : "no"); } catch { /* Session only. */ }
    setSession(allow ? session || crypto.randomUUID() : "");
    setOpen(false);
  }
  if (!open) return null;
  return (
    <aside data-private aria-label="Usage sharing" className="fixed right-4 bottom-4 z-[9999] max-w-[min(390px,calc(100vw-32px))] rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-800 shadow-xl">
      <strong>Share your RivalMap usage?</strong>
      <p className="my-2 leading-5">Platform super admins can see your name, screens visited, active time and action counts for 30 days. No typed content is shared. Change this anytime in your profile under Usage sharing.</p>
      <div className="flex gap-2">
        <button type="button" className="rounded-lg border px-3 py-2" onClick={() => choose(false)}>{session ? "Stop sharing" : "Don’t share"}</button>
        <button type="button" className="rounded-lg bg-blue-800 px-3 py-2 text-white" onClick={() => choose(true)}>{session ? "Keep sharing" : "Share usage"}</button>
      </div>
    </aside>
  );
}
