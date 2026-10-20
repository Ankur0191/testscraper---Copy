"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  Bell,
  CheckCheck,
  Cpu,
  ExternalLink,
  Factory,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  fetchIntelligenceNotifications,
  markIntelligenceNotificationRead,
} from "@/app/(app)/actions";
import type { IntelligenceNotificationRow } from "@/lib/supabase/types";

type ConnectionState = "connecting" | "live" | "offline";
type PillarFilter = "all" | "digital" | "industrial";
type NotificationItem = IntelligenceNotificationRow & {
  competitor_name: string | null;
  competitor_domain: string | null;
};

type NotificationContextValue = {
  notifications: NotificationItem[];
  unreadCount: number;
  connectionState: ConnectionState;
  connectionMessage: string | null;
  lastCheckedAt: string | null;
  soundEnabled: boolean;
  isOpen: boolean;
  latestIncoming: NotificationItem | null;
  setIsOpen: (open: boolean) => void;
  toggleSound: () => void;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissIncoming: () => void;
  refresh: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);
const POLL_INTERVAL_MS = 15_000;
const PILLAR_LIMIT = 40;

function useNotificationContext() {
  const value = useContext(NotificationContext);
  if (!value) {
    throw new Error("Notification components must be inside NotificationProvider.");
  }
  return value;
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function pillarLabel(pillar: IntelligenceNotificationRow["pillar"]) {
  if (pillar === "digital") return "Digital";
  if (pillar === "industrial") return "Industrial";
  return "Operational";
}

function pillarDescription(pillar: IntelligenceNotificationRow["pillar"]) {
  if (pillar === "digital") return "Web assets, software, infrastructure and detected technology changes";
  if (pillar === "industrial") return "Facilities, laboratories, equipment and industrial capability signals";
  return "Cross-functional business and operating signals";
}

function PillarIcon({ pillar }: { pillar: IntelligenceNotificationRow["pillar"] }) {
  if (pillar === "industrial") return <Factory className="h-4 w-4" />;
  if (pillar === "operational") return <Activity className="h-4 w-4" />;
  return <Cpu className="h-4 w-4" />;
}

function validExternalUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function displayEvent(value: string) {
  return value.replace(/_/g, " ").replace(/\s+/g, " ").trim();
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [latestIncoming, setLatestIncoming] = useState<NotificationItem | null>(null);
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastSoundAtRef = useRef(0);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const completedInitialLoadRef = useRef(false);
  const aliveRef = useRef(true);

  const playNotificationSound = useCallback(() => {
    if (typeof window === "undefined" || !window.AudioContext) return;
    try {
      const AudioContextConstructor = window.AudioContext;
      const context = audioContextRef.current ?? new AudioContextConstructor();
      audioContextRef.current = context;
      if (context.state === "suspended") void context.resume();

      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(740, now);
      oscillator.frequency.setValueAtTime(980, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.24);
    } catch (error) {
      console.warn("[RivalMap] Could not play notification sound.", error);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const result = await fetchIntelligenceNotifications();
      if (!aliveRef.current) return;

      const nextNotifications = result.notifications as NotificationItem[];
      const knownIds = knownIdsRef.current;
      const incoming = completedInitialLoadRef.current
        ? nextNotifications.filter((item) => !knownIds.has(item.id) && item.is_new)
        : [];

      knownIdsRef.current = new Set(nextNotifications.map((item) => item.id));
      completedInitialLoadRef.current = true;
      setNotifications(nextNotifications);
      setUnreadCount(result.unreadCount);
      setLastCheckedAt(result.checkedAt);
      setConnectionState("live");
      setConnectionMessage(null);

      if (incoming.length > 0) {
        const newest = incoming[0];
        setLatestIncoming(newest);
        const now = Date.now();
        if (soundEnabledRef.current && now - lastSoundAtRef.current > 2200) {
          lastSoundAtRef.current = now;
          playNotificationSound();
        }
      }
    } catch (error: unknown) {
      if (!aliveRef.current) return;
      setConnectionState("offline");
      setConnectionMessage(
        error instanceof Error
          ? error.message
          : "Supabase notification refresh failed. Retry in a moment."
      );
      console.error("[RivalMap] Notification refresh failed.", error);
    }
  }, [playNotificationSound]);

  useEffect(() => {
    aliveRef.current = true;
    void refresh();
    const interval = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      aliveRef.current = false;
      window.clearInterval(interval);
    };
  }, [refresh]);

  const toggleSound = useCallback(() => {
    const next = !soundEnabledRef.current;
    soundEnabledRef.current = next;
    setSoundEnabled(next);
    if (next) playNotificationSound();
  }, [playNotificationSound]);

  const markRead = useCallback(async (id: string) => {
    const existing = notifications.find((item) => item.id === id);
    if (!existing?.is_new) return;
    setNotifications((current) =>
      current.map((item) => item.id === id ? { ...item, is_new: false, read_at: new Date().toISOString() } : item)
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    try {
      await markIntelligenceNotificationRead(id, false);
      await refresh();
    } catch (error) {
      console.error("[RivalMap] Could not mark notification as read.", error);
      await refresh();
    }
  }, [notifications, refresh]);

  const markAllRead = useCallback(async () => {
    if (unreadCount === 0) return;
    setNotifications((current) =>
      current.map((item) => item.is_new ? { ...item, is_new: false, read_at: new Date().toISOString() } : item)
    );
    setUnreadCount(0);
    try {
      await markIntelligenceNotificationRead(undefined, true);
      await refresh();
    } catch (error) {
      console.error("[RivalMap] Could not mark notifications as read.", error);
      await refresh();
    }
  }, [refresh, unreadCount]);

  const dismissIncoming = useCallback(() => setLatestIncoming(null), []);

  const value = useMemo<NotificationContextValue>(() => ({
    notifications,
    unreadCount,
    connectionState,
    connectionMessage,
    lastCheckedAt,
    soundEnabled,
    isOpen,
    latestIncoming,
    setIsOpen,
    toggleSound,
    markRead,
    markAllRead,
    dismissIncoming,
    refresh,
  }), [
    notifications, unreadCount, connectionState, connectionMessage, lastCheckedAt,
    soundEnabled, isOpen, latestIncoming, toggleSound, markRead, markAllRead,
    dismissIncoming, refresh,
  ]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <FloatingNotificationBubble />
    </NotificationContext.Provider>
  );
}

export function NotificationBell() {
  const { unreadCount, isOpen, setIsOpen } = useNotificationContext();

  return (
    <button
      type="button"
      onClick={() => setIsOpen(!isOpen)}
      aria-label={unreadCount > 0 ? "Open notifications, " + unreadCount + " unread" : "Open notifications"}
      aria-expanded={isOpen}
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
    >
      <Bell className="h-5 w-5" />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-black leading-none text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );
}

type BubblePosition = { x: number; y: number };
type DragState = { pointerId: number; startX: number; startY: number; startLeft: number; startTop: number };

function clampPosition(position: BubblePosition, viewport: { width: number; height: number }): BubblePosition {
  return {
    x: Math.max(8, Math.min(viewport.width - 64, position.x)),
    y: Math.max(8, Math.min(viewport.height - 64, position.y)),
  };
}

function FloatingNotificationBubble() {
  const {
    notifications,
    unreadCount,
    connectionState,
    connectionMessage,
    lastCheckedAt,
    soundEnabled,
    isOpen,
    latestIncoming,
    setIsOpen,
    toggleSound,
    markRead,
    markAllRead,
    dismissIncoming,
    refresh,
  } = useNotificationContext();

  const [position, setPosition] = useState<BubblePosition | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });
  const [panelFilter, setPanelFilter] = useState<PillarFilter>("all");
  const dragState = useRef<DragState | null>(null);
  const didDrag = useRef(false);

  useEffect(() => {
    const updateViewport = () => {
      const nextViewport = { width: window.innerWidth, height: window.innerHeight };
      setViewport(nextViewport);
      setPosition((current) => current ? clampPosition(current, nextViewport) : null);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setViewport({ width: window.innerWidth, height: window.innerHeight });
    dragState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: position?.x ?? rect.left,
      startTop: position?.y ?? rect.top,
    };
    didDrag.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 5) didDrag.current = true;
    if (didDrag.current) {
      const currentViewport = { width: window.innerWidth, height: window.innerHeight };
      setPosition(clampPosition({
        x: drag.startLeft + deltaX,
        y: drag.startTop + deltaY,
      }, currentViewport));
      setViewport(currentViewport);
    }
  };

  const onPointerUp = () => { dragState.current = null; };
  const toggleTray = () => {
    if (didDrag.current) { didDrag.current = false; return; }
    const next = !isOpen;
    setIsOpen(next);
    if (next) dismissIncoming();
  };

  const visibleNotifications = notifications.filter((item) => {
    if (panelFilter === "digital") return item.pillar === "digital";
    if (panelFilter === "industrial") return item.pillar === "industrial";
    return true;
  });

  const panelLeft = position ? Math.max(12, Math.min(position.x + 58 - 352, viewport.width - 364)) : null;
  const panelTop = position ? Math.max(12, Math.min(position.y - 450, viewport.height - 472)) : null;
  const toastLeft = position ? Math.max(12, Math.min(position.x - 266, viewport.width - 310)) : null;
  const toastTop = position
    ? position.y < viewport.height / 2
      ? Math.min(viewport.height - 98, position.y + 68)
      : Math.max(12, position.y - 88)
    : null;

  return (
    <>
      {!isOpen && latestIncoming && (
        <div
          className="fixed z-[79] w-[min(286px,calc(100vw-24px))] rounded-2xl border border-violet-100 bg-white p-3 shadow-[0_18px_55px_rgba(31,41,55,0.2)]"
          style={position ? { left: toastLeft ?? undefined, top: toastTop ?? undefined } : { right: 82, bottom: 22 }}
          role="status"
        >
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <PillarIcon pillar={latestIncoming.pillar} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center gap-1.5">
                <span className="text-[9px] font-black uppercase tracking-widest text-violet-600">
                  New {pillarLabel(latestIncoming.pillar)} signal
                </span>
              </div>
              <p className="line-clamp-2 text-[12px] font-extrabold leading-snug text-gray-900">{latestIncoming.title}</p>
              {latestIncoming.competitor_name && (
                <p className="mt-1 text-[10px] font-bold text-violet-700">{latestIncoming.competitor_name}</p>
              )}
              {latestIncoming.summary && (
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-gray-500">{latestIncoming.summary}</p>
              )}
            </div>
            <button
              type="button"
              onClick={dismissIncoming}
              aria-label="Dismiss new notification"
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            ><X className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}

      {isOpen && (
        <section
          className="fixed z-[80] flex max-h-[min(540px,calc(100vh-24px))] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_22px_70px_rgba(17,24,39,0.24)]"
          style={position ? { left: panelLeft ?? undefined, top: panelTop ?? undefined } : { right: 16, bottom: 84 }}
          aria-label="Intelligence notifications"
        >
          <header className="border-b border-gray-100 bg-white px-4 pb-3 pt-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Bell className="h-4 w-4" /></span>
                <div>
                  <h2 className="text-[13px] font-extrabold text-gray-900">Intelligence alerts</h2>
                  <p className="mt-0.5 text-[10px] font-semibold text-gray-400">
                    {connectionState === "live" ? "Supabase connected · checks every 15s" : connectionState === "connecting" ? "Connecting to Supabase…" : "Could not refresh Supabase"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-800"
              ><X className="h-4 w-4" /></button>
            </div>
            {connectionMessage && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[10px] leading-relaxed text-rose-700">{connectionMessage}</p>}
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleSound}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition-colors ${soundEnabled ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}
                title={soundEnabled ? "Turn alert sound off" : "Enable sound for incoming alerts"}
              >{soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}{soundEnabled ? "Sound on" : "Enable sound"}</button>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => void refresh()} className="rounded-lg px-2 py-1.5 text-[10px] font-bold text-gray-500 hover:bg-gray-50">Refresh</button>
                <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold text-gray-500 hover:bg-gray-50 disabled:opacity-40"><CheckCheck className="h-3.5 w-3.5" /> Read all</button>
              </div>
            </div>
            <div className="mt-3 flex gap-1 rounded-lg bg-gray-50 p-1">
              {([
                ["all", "All"],
                ["digital", "Digital"],
                ["industrial", "Industrial"],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setPanelFilter(value)} className={`flex-1 rounded-md px-2 py-1.5 text-[10px] font-extrabold ${panelFilter === value ? "bg-white text-violet-700 shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>{label}</button>
              ))}
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {visibleNotifications.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Bell className="mx-auto h-6 w-6 text-gray-200" />
                <p className="mt-2 text-[12px] font-extrabold text-gray-700">{connectionState === "offline" ? "Alerts could not be loaded" : "No signals in this filter"}</p>
                <p className="mt-1 text-[11px] text-gray-400">{connectionMessage ?? "Choose another pillar or wait for the next Supabase refresh."}</p>
              </div>
            ) : visibleNotifications.map((notification) => {
              const source = validExternalUrl(notification.source_url);
              return (
                <article key={notification.id} className={`border-b border-gray-50 px-4 py-3 transition-colors hover:bg-gray-50/80 ${notification.is_new ? "bg-violet-50/35" : "bg-white"}`}>
                  <div className="flex items-start gap-2.5">
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${notification.pillar === "industrial" ? "bg-amber-50 text-amber-700" : notification.pillar === "operational" ? "bg-sky-50 text-sky-700" : "bg-violet-50 text-violet-700"}`}><PillarIcon pillar={notification.pillar} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">{pillarLabel(notification.pillar)}</span>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-gray-500">{displayEvent(notification.event_type)}</span>
                        {notification.label === "new" && <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-violet-700">New</span>}
                      </div>
                      {notification.competitor_name && <p className="mt-1 text-[10px] font-bold text-violet-700">{notification.competitor_name}{notification.competitor_domain ? " · " + notification.competitor_domain : ""}</p>}
                      <button type="button" onClick={() => void markRead(notification.id)} className="mt-1 block w-full text-left text-[11px] font-extrabold leading-snug text-gray-900 hover:text-violet-700">{notification.title}</button>
                      {notification.summary && <p className="mt-1 line-clamp-3 text-[10px] leading-relaxed text-gray-500">{notification.summary}</p>}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[9px] font-medium text-gray-400">{formatTime(notification.created_at)}</span>
                        {source && <a href={source} target="_blank" rel="noreferrer" onClick={() => void markRead(notification.id)} className="inline-flex items-center gap-1 text-[9px] font-bold text-violet-600 hover:text-violet-800">Evidence <ExternalLink className="h-3 w-3" /></a>}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <footer className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-4 py-2">
            <span className="text-[9px] font-semibold text-gray-400">{unreadCount.toLocaleString()} unread workspace alerts · {visibleNotifications.length} displayed</span>
            <span className={`inline-flex items-center gap-1 text-[9px] font-bold ${connectionState === "live" ? "text-emerald-600" : connectionState === "connecting" ? "text-amber-600" : "text-rose-600"}`}><span className={`h-1.5 w-1.5 rounded-full ${connectionState === "live" ? "bg-emerald-500" : connectionState === "connecting" ? "bg-amber-400" : "bg-rose-500"}`} />{connectionState === "live" ? "Live" : connectionState === "connecting" ? "Connecting" : "Offline"}{lastCheckedAt ? " · " + new Date(lastCheckedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}</span>
          </footer>
        </section>
      )}

      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={toggleTray}
        aria-label="Drag or open floating intelligence notifications"
        aria-expanded={isOpen}
        title="Drag anywhere · Click to open alerts"
        className="fixed z-[81] flex h-14 w-14 select-none items-center justify-center rounded-[20px] border border-white/20 bg-gradient-to-br from-violet-600 via-violet-600 to-indigo-700 text-white shadow-[0_12px_35px_rgba(109,40,217,0.42)] transition-[box-shadow,transform] hover:shadow-[0_16px_42px_rgba(109,40,217,0.5)] active:scale-95"
        style={position ? { left: position.x, top: position.y, touchAction: "none", cursor: "grab" } : { right: 22, bottom: 22, touchAction: "none", cursor: "grab" }}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-black text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        {connectionState === "live" && <span className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full border border-violet-700 bg-emerald-300" />}
      </button>
    </>
  );
}

export function TechnologyNotificationFeed({
  pillarFilter,
  onPillarChange,
  companyFilter = "all",
}: {
  pillarFilter?: PillarFilter;
  onPillarChange?: (filter: PillarFilter) => void;
  companyFilter?: string;
}) {
  const { notifications, connectionState, connectionMessage, unreadCount, markRead, refresh } = useNotificationContext();
  const [localFilter, setLocalFilter] = useState<PillarFilter>("all");
  const filter = pillarFilter ?? localFilter;

  const items = notifications.filter((item) => {
    if (filter !== "all" && item.pillar !== filter) return false;
    if (companyFilter !== "all" && item.competitor_id !== companyFilter) return false;
    return true;
  }).slice(0, 8);

  const digitalCount = notifications.filter((item) => item.pillar === "digital" && (companyFilter === "all" || item.competitor_id === companyFilter)).length;
  const industrialCount = notifications.filter((item) => item.pillar === "industrial" && (companyFilter === "all" || item.competitor_id === companyFilter)).length;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#101820] text-slate-100 shadow-[0_8px_30px_rgba(15,23,42,0.12)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-300/10 text-cyan-300"><Activity className="h-4 w-4" /></span>
          <div>
            <h2 className="text-[13px] font-extrabold tracking-wide text-white">Live intelligence tape</h2>
            <p className="mt-0.5 text-[10px] text-slate-400">New digital detections and industrial capability evidence, from Supabase</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-white/5 p-1">
          {([
            ["all", "All signals"],
            ["digital", "Digital"],
            ["industrial", "Industrial"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => { setLocalFilter(value); onPillarChange?.(value); }}
              className={`rounded-md px-2.5 py-1.5 text-[10px] font-extrabold transition-colors ${filter === value ? "bg-cyan-300 text-slate-950 shadow-sm" : "text-slate-300 hover:bg-white/10"}`}
            >{label}</button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-2.5">
        <span className="text-[10px] text-slate-400">{unreadCount.toLocaleString()} unread workspace signals · {digitalCount} digital / {industrialCount} industrial in recent feed</span>
        <div className="flex items-center gap-3">
          {connectionMessage && <span title={connectionMessage} className="max-w-[220px] truncate text-[9px] text-rose-300">Feed issue: {connectionMessage}</span>}
          <button type="button" onClick={() => void refresh()} className="text-[10px] font-bold text-cyan-300 hover:text-white">Refresh now</button>
          <span className={`inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider ${connectionState === "live" ? "text-emerald-300" : connectionState === "connecting" ? "text-amber-300" : "text-rose-300"}`}><span className={`h-1.5 w-1.5 rounded-full ${connectionState === "live" ? "bg-emerald-300" : connectionState === "connecting" ? "bg-amber-300" : "bg-rose-300"}`} />{connectionState === "live" ? "Live" : connectionState === "connecting" ? "Connecting" : "Offline"}</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Cpu className="mx-auto h-6 w-6 text-slate-600" />
          <p className="mt-2 text-[12px] font-bold text-white">{connectionState === "offline" ? "Unable to read the Supabase feed" : "No signals match this view"}</p>
          <p className="mx-auto mt-1 max-w-lg text-[10px] leading-relaxed text-slate-400">{connectionMessage ?? (filter === "digital" ? "Digital signals are filtered separately from industrial facility and equipment discoveries." : filter === "industrial" ? "Industrial signals cover facilities, laboratories, equipment and capability evidence." : "All signals combines the latest digital and industrial discoveries.")}</p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {items.map((item) => {
            const source = validExternalUrl(item.source_url);
            return (
              <article key={item.id} className={`flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-white/[0.035] ${item.is_new ? "bg-cyan-300/[0.035]" : ""}`}>
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${item.pillar === "industrial" ? "border-amber-300/20 bg-amber-300/10 text-amber-200" : "border-cyan-300/20 bg-cyan-300/10 text-cyan-200"}`}><PillarIcon pillar={item.pillar} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-[9px] font-black uppercase tracking-widest ${item.pillar === "industrial" ? "text-amber-200" : "text-cyan-200"}`}>{pillarLabel(item.pillar)}</span>
                    <span className="rounded border border-white/10 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-slate-400">{displayEvent(item.event_type)}</span>
                    {item.label === "new" && <span className="rounded bg-emerald-300/10 px-1.5 py-0.5 text-[8px] font-black uppercase text-emerald-200">New</span>}
                  </div>
                  <p className="mt-1 text-[10px] font-bold text-slate-300">{item.competitor_name ?? "Company not mapped"}{item.competitor_domain ? " · " + item.competitor_domain : ""}</p>
                  <button type="button" onClick={() => void markRead(item.id)} className="mt-1 block text-left text-[11px] font-extrabold leading-snug text-white hover:text-cyan-200">{item.title}</button>
                  {item.summary && <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-400">{item.summary}</p>}
                  <div className="mt-2 flex items-center gap-3">
                    <span className="text-[9px] text-slate-500">{formatTime(item.created_at)}</span>
                    {source && <a href={source} target="_blank" rel="noreferrer" onClick={() => void markRead(item.id)} className="inline-flex items-center gap-1 text-[9px] font-bold text-cyan-200 hover:text-white">View evidence <ExternalLink className="h-3 w-3" /></a>}
                  </div>
                </div>
                {item.is_new && <span title="Unread" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />}
              </article>
            );
          })}
        </div>
      )}
      <div className="border-t border-white/10 bg-black/10 px-5 py-2 text-[9px] text-slate-500">Updated from Supabase every 15 seconds · Digital and industrial records are kept as separate intelligence pillars</div>
    </section>
  );
}
