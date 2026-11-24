"use client";

import { useEffect, useMemo, useState } from "react";
import type { ElementType } from "react";
import {
  Bell, Check, ChevronDown, Globe2, Palette, RotateCcw, Save,
  Settings2, SlidersHorizontal, Activity,
} from "lucide-react";
import {
  applyWorkspaceTheme,
  DEFAULT_WORKSPACE_SETTINGS,
  GEOGRAPHIES,
  normalizeWorkspaceSettings,
  PRIORITY_TOPICS,
  SERVICE_LINES,
  WORKSPACE_THEMES,
  type PriorityLevel,
  type WorkspaceSettings,
  type WorkspaceThemeId,
} from "@/lib/workspace/settings";

const STORAGE_KEY = "rivalmap:workspace-settings-cache";

function SectionHeading({ icon: Icon, eyebrow, title, description }: {
  icon: ElementType; eyebrow: string; title: string; description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-[9px] font-extrabold uppercase tracking-[0.17em] text-[var(--accent)]">{eyebrow}</p>
        <h2 className="mt-0.5 text-[16px] font-extrabold tracking-tight text-slate-900">{title}</h2>
        <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function ToggleRow({ title, description, checked, onChange }: {
  title: string; description: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <div className="min-w-0">
        <p className="text-[11px] font-extrabold text-slate-800">{title}</p>
        <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 ${checked ? "bg-[var(--accent)]" : "bg-slate-300"}`}
      >
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`} />
      </button>
    </div>
  );
}

export default function WorkspaceSettingsPage() {
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_WORKSPACE_SETTINGS);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    try {
      const cached = window.localStorage.getItem(STORAGE_KEY);
      if (cached) {
        const next = normalizeWorkspaceSettings(JSON.parse(cached));
        setSettings(next);
        applyWorkspaceTheme(next.theme, false);
      } else {
        const theme = window.localStorage.getItem("rivalmap:workspace-theme");
        const next = normalizeWorkspaceSettings({ theme });
        setSettings(next);
        applyWorkspaceTheme(next.theme, false);
      }
    } catch {
      // Invalid local preview preferences are ignored in favour of defaults.
    } finally {
      setReady(true);
    }
  }, []);

  const selectedTheme = useMemo(
    () => WORKSPACE_THEMES.find((theme) => theme.id === settings.theme) ?? WORKSPACE_THEMES[0],
    [settings.theme]
  );

  const update = (patch: Partial<WorkspaceSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
    setSaved(false);
  };

  const toggleListValue = (key: "serviceLines" | "geographies", id: string) => {
    const current = settings[key];
    if (current.includes(id) && current.length === 1) return;
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    update({ [key]: next } as Partial<WorkspaceSettings>);
  };

  const chooseTheme = (theme: WorkspaceThemeId) => {
    update({ theme });
    applyWorkspaceTheme(theme);
  };

  const save = () => {
    const next = normalizeWorkspaceSettings(settings);
    setSettings(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      applyWorkspaceTheme(next.theme);
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };

  const reset = () => {
    setSettings(DEFAULT_WORKSPACE_SETTINGS);
    applyWorkspaceTheme(DEFAULT_WORKSPACE_SETTINGS.theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_WORKSPACE_SETTINGS));
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };

  if (!ready) {
    return <div className="flex min-h-[60vh] items-center justify-center text-xs font-semibold text-slate-400">Loading workspace preferences…</div>;
  }

  return (
    <main className="min-h-full bg-[var(--background)] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-[var(--accent)]">RivalMap · Workspace configuration</p>
            <h1 className="mt-1 text-[26px] font-black tracking-tight text-[var(--foreground)]">Workspace settings</h1>
            <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-slate-500">Configure your competitive coverage, executive priorities, appearance and intelligence alerts.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 text-[11px] font-bold text-slate-600 transition hover:border-slate-300">
              <RotateCcw className="h-3.5 w-3.5" /> Reset defaults
            </button>
            <button type="button" onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-[11px] font-extrabold text-white shadow-sm transition hover:opacity-90">
              <Save className="h-3.5 w-3.5" /> Save preferences
            </button>
          </div>
        </header>

        <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Settings2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold text-amber-900">Demo workspace preferences</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-amber-800">These demo preferences are stored in this browser. Theme selection applies immediately; cross-device profile sync and role-based editing are not connected to this screen yet.</p>
          </div>
          {saved && <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[9px] font-extrabold text-emerald-700"><Check className="h-3 w-3" /> Saved{savedAt ? ` · ${savedAt}` : ""}</span>}
        </div>

        <section id="appearance" className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={Palette} eyebrow="Appearance" title="Choose a workspace theme" description="Choose a visual system for the same workspace. Theme changes apply immediately and are remembered in this browser; your data and navigation stay unchanged." />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {WORKSPACE_THEMES.map((theme) => {
              const active = settings.theme === theme.id;
              return (
                <button key={theme.id} type="button" onClick={() => chooseTheme(theme.id)} aria-pressed={active}
                  className={`rounded-2xl border p-3 text-left transition-all ${active ? "border-[var(--accent)] ring-2 ring-[var(--accent-soft)]" : "border-slate-200 hover:border-slate-300"}`}>
                  <div className="overflow-hidden rounded-xl border border-slate-100 p-2" style={{ background: theme.preview[0] }}>
                    <div className="flex gap-2">
                      <div className="w-1/4 rounded-md bg-white p-2">
                        <div className="mb-2 h-2 rounded" style={{ background: theme.preview[1] }} />
                        <div className="mb-1 h-1 rounded bg-slate-200" /><div className="h-1 rounded bg-slate-100" />
                      </div>
                      <div className="flex-1 space-y-2 rounded-md bg-white p-2">
                        <div className="h-2 w-2/3 rounded" style={{ background: theme.preview[1] }} />
                        <div className="h-7 rounded-md" style={{ background: theme.preview[0], border: "1px solid " + theme.preview[2] }} />
                        <div className="flex gap-1"><div className="h-3 flex-1 rounded" style={{ background: theme.preview[1] }} /><div className="h-3 flex-1 rounded" style={{ background: theme.preview[2] }} /></div>
                      </div>
                    </div>
                    <div className="mt-2 flex h-5 items-center rounded-md px-2 text-[8px] font-extrabold text-white" style={{ background: theme.accent }}>RIVALMAP WORKSPACE</div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[12px] font-extrabold text-slate-800">{theme.name}</span>
                    {active && <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[var(--accent)]"><Check className="h-3 w-3" /> Selected</span>}
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{theme.description}</p>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[10px] text-slate-400">Current preview: {selectedTheme.name}. Theme changes are applied immediately and remembered in this browser.</p>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={Activity} eyebrow="Monitoring scope" title="Service lines" description="Select the TIC and technical-assurance capabilities that matter to this competitive workspace. Keep at least one enabled." />
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {SERVICE_LINES.map((item) => {
              const checked = settings.serviceLines.includes(item.id);
              return (
                <label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 transition hover:border-[var(--accent)]">
                  <input type="checkbox" checked={checked} onChange={() => toggleListValue("serviceLines", item.id)} className="h-4 w-4 accent-[var(--accent)]" />
                  <span className="text-[11px] font-bold leading-relaxed text-slate-700">{item.label}</span>
                </label>
              );
            })}
          </div>
          <div className="mb-3 mt-6 flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-[var(--accent)]" /><h3 className="text-[12px] font-extrabold text-slate-800">Geographic coverage</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {GEOGRAPHIES.map((item) => {
              const checked = settings.geographies.includes(item.id);
              return (
                <label key={item.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-bold transition ${checked ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]" : "border-slate-200 text-slate-500"}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleListValue("geographies", item.id)} className="h-3.5 w-3.5 accent-[var(--accent)]" />{item.label}
                </label>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={SlidersHorizontal} eyebrow="Signal ranking" title="Monitoring priorities" description="Set the priority of each signal category to make executive attention consistent across the workspace." />
          <div className="overflow-hidden rounded-xl border border-slate-200">
            {PRIORITY_TOPICS.map((topic, index) => (
              <div key={topic.id} className={`grid gap-2 px-3.5 py-3 sm:grid-cols-[minmax(0,1fr)_160px] sm:items-center sm:px-4 ${index % 2 ? "bg-slate-50/70" : "bg-white"}`}>
                <div><p className="text-[11px] font-extrabold text-slate-800">{topic.label}</p><p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{topic.description}</p></div>
                <label className="flex items-center gap-2">
                  <span className="w-14 text-[9px] font-bold uppercase tracking-wider text-slate-400">Priority</span>
                  <span className="relative flex-1">
                    <select value={settings.prioritySettings[topic.id]} onChange={(event) => update({ prioritySettings: { ...settings.prioritySettings, [topic.id]: event.target.value as PriorityLevel } })}
                      className="w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 py-2 pr-8 text-[10px] font-extrabold text-slate-700 outline-none focus:border-[var(--accent)]">
                      <option value="critical">Critical</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
                    </select><ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  </span>
                </label>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={Bell} eyebrow="Notifications" title="Alert preferences" description="Choose which updates should surface in the in-app notification centre and weekly executive summary." />
          <div className="grid gap-2 sm:grid-cols-2">
            <ToggleRow title="In-app notifications" description="Show new intelligence and workspace updates in the notification centre." checked={settings.notifications.inApp} onChange={(inApp) => update({ notifications: { ...settings.notifications, inApp } })} />
            <ToggleRow title="Critical signal alerts" description="Highlight M&A, major contracts and other critical developments." checked={settings.notifications.criticalAlerts} onChange={(criticalAlerts) => update({ notifications: { ...settings.notifications, criticalAlerts } })} />
            <ToggleRow title="High-priority alerts" description="Highlight significant financial, expansion and capability developments." checked={settings.notifications.highAlerts} onChange={(highAlerts) => update({ notifications: { ...settings.notifications, highAlerts } })} />
            <ToggleRow title="Weekly intelligence digest" description="Enable a weekly executive summary preference for this workspace." checked={settings.notifications.weeklyDigest} onChange={(weeklyDigest) => update({ notifications: { ...settings.notifications, weeklyDigest } })} />
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] py-4">
          <p className="text-[10px] text-slate-400">Preferences in this presentation build are stored locally in this browser.</p>
          <button type="button" onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-[11px] font-extrabold text-white shadow-sm transition hover:opacity-90">
            <Save className="h-3.5 w-3.5" /> Save workspace settings
          </button>
        </footer>
      </div>
    </main>
  );
}
