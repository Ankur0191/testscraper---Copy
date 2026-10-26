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
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { useOrgContext } from "@/lib/context/OrgContext";
import type { IntelligenceNotificationRow } from "@/lib/supabase/types";

type ConnectionState = "connecting" | "live" | "offline";

type CompetitorReference = { name: string; domain: string | null };
type PillarUnreadCounts = Record<"digital" | "industrial" | "operational", number>;

type NotificationContextValue = {
  notifications: IntelligenceNotificationRow[];
  competitorsById: Record<string, CompetitorReference>;
  unreadCountsByPillar: PillarUnreadCounts;
  unreadCount: number;
  connectionState: ConnectionState;
  connectionMessage: string | null;
  soundEnabled: boolean;
  isOpen: boolean;
  latestIncoming: IntelligenceNotificationRow | null;
  setIsOpen: (open: boolean) => void;
  toggleSound: () => void;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissIncoming: () => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);
const NOTIFICATION_LIMIT = 50;

function useNotificationContext() {
  const value = useContext(NotificationContext);
  if (!value) {
    throw new Error("Notification components must be inside NotificationProvider.");
  }
  return value;
}

/** Small shared controls for other navigation surfaces (e.g. the sidebar). */
export function useNotificationControls() {
  const { unreadCount, isOpen, setIsOpen } = useNotificationContext();
  return { unreadCount, isOpen, setIsOpen };
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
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

function PillarIcon({ pillar }: { pillar: IntelligenceNotificationRow["pillar"] }) {
  if (pillar === "industrial") return <Factory className="h-4 w-4" />;
  if (pillar === "operational") return <Activity className="h-4 w-4" />;
  return <Cpu className="h-4 w-4" />;
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { organizationId } = useOrgContext();
  const [notifications, setNotifications] = useState<IntelligenceNotificationRow[]>([]);
  const [competitorsById, setCompetitorsById] = useState<Record<string, CompetitorReference>>({});
  const [unreadCountsByPillar, setUnreadCountsByPillar] = useState<PillarUnreadCounts>({
    digital: 0,
    industrial: 0,
    operational: 0,
  });
  const [dataOrganizationId, setDataOrganizationId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [connectionOrganizationId, setConnectionOrganizationId] = useState<string | null>(null);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundPreferenceLoaded, setSoundPreferenceLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [latestIncoming, setLatestIncoming] = useState<IntelligenceNotificationRow | null>(null);
  const [latestIncomingOrganizationId, setLatestIncomingOrganizationId] = useState<string | null>(null);
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastSoundAtRef = useRef(0);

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

  useEffect(() => {
    let saved = false;
    try {
      saved = window.localStorage.getItem("rivalmap.notificationSoundEnabled") === "true";
    } catch {
      // Storage can be unavailable in private browsing; keep the session usable.
    }
    soundEnabledRef.current = saved;
    // localStorage is browser-only; load the persisted preference after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoundEnabled(saved);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoundPreferenceLoaded(true);
  }, []);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    if (!soundPreferenceLoaded) return;
    try {
      window.localStorage.setItem("rivalmap.notificationSoundEnabled", String(soundEnabled));
    } catch {
      // The toggle still works for this page session if storage is blocked.
    }
  }, [soundEnabled, soundPreferenceLoaded]);

  // Browsers may suspend Web Audio after a full page reload. A real user gesture
  // resumes the already-enabled context; it does not require toggling sound off/on.
  useEffect(() => {
    if (!soundEnabled || typeof window === "undefined" || !window.AudioContext) return;
    const unlock = () => {
      try {
        const AudioContextConstructor = window.AudioContext;
        const context = audioContextRef.current ?? new AudioContextConstructor();
        audioContextRef.current = context;
        if (context.state === "suspended") void context.resume();
      } catch {
        // A later user gesture can retry if the browser blocks audio.
      }
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [soundEnabled]);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED || !organizationId) {
      return;
    }

    const activeOrganizationId = organizationId;
    let alive = true;
    const supabase = createClient();

    async function loadRecentNotifications() {
      const pillars = ["digital", "industrial", "operational"] as const;
      const [listResults, unreadResults, competitorsResult] = await Promise.all([
        Promise.all(pillars.map((pillar) =>
          supabase
            .from("intelligence_notifications")
            .select("*")
            .eq("organization_id", activeOrganizationId)
            .eq("pillar", pillar)
            .order("created_at", { ascending: false })
            .limit(NOTIFICATION_LIMIT)
        )),
        Promise.all(pillars.map((pillar) =>
          supabase
            .from("intelligence_notifications")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", activeOrganizationId)
            .eq("pillar", pillar)
            .eq("is_new", true)
        )),
        supabase
          .from("competitors")
          .select("id, name, domain")
          .eq("organization_id", activeOrganizationId),
      ]);

      if (!alive) return;
      const failedList = listResults.find((result) => result.error);
      if (failedList?.error) {
        setConnectionOrganizationId(activeOrganizationId);
        setConnectionMessage(failedList.error.message);
        setConnectionState("offline");
        return;
      }

      // Query each pillar independently so an industrial scan burst never hides digital or operational signals.
      const combined = listResults
        .flatMap((result) => (result.data ?? []) as IntelligenceNotificationRow[])
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, NOTIFICATION_LIMIT * pillars.length);
      const unreadByPillar: PillarUnreadCounts = {
        digital: unreadResults[0].error ? 0 : (unreadResults[0].count ?? 0),
        industrial: unreadResults[1].error ? 0 : (unreadResults[1].count ?? 0),
        operational: unreadResults[2].error ? 0 : (unreadResults[2].count ?? 0),
      };
      const competitorMap: Record<string, CompetitorReference> = {};
      if (!competitorsResult.error) {
        for (const competitor of competitorsResult.data ?? []) {
          competitorMap[competitor.id] = { name: competitor.name, domain: competitor.domain };
        }
      }

      setNotifications(combined);
      setCompetitorsById(competitorMap);
      setDataOrganizationId(activeOrganizationId);
      setUnreadCountsByPillar(unreadByPillar);
      setUnreadCount(unreadByPillar.digital + unreadByPillar.industrial + unreadByPillar.operational);
      if (competitorsResult.error) {
        setConnectionMessage("Alerts are live; company labels could not be loaded: " + competitorsResult.error.message);
      }
    }

    void loadRecentNotifications();

    const channel = supabase
      .channel("intelligence-notifications-" + activeOrganizationId)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "intelligence_notifications",
          filter: "organization_id=eq." + activeOrganizationId,
        },
        (payload) => {
          if (!alive) return;
          const notification = payload.new as IntelligenceNotificationRow;
          setNotifications((current) => {
            // Keep a separate rolling window per pillar so live industrial bursts
            // cannot erase the Digital or Operational history from the active feed.
            const merged = [
              notification,
              ...current.filter((item) => item.id !== notification.id),
            ];
            const pillarWindows = (["digital", "industrial", "operational"] as const).flatMap((pillar) =>
              merged
                .filter((item) => item.pillar === pillar)
                .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                .slice(0, NOTIFICATION_LIMIT)
            );
            return pillarWindows
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          });
          setDataOrganizationId(activeOrganizationId);
          setLatestIncomingOrganizationId(activeOrganizationId);
          if (notification.is_new) {
            setUnreadCount((current) => current + 1);
            setUnreadCountsByPillar((current) => ({
              ...current,
              [notification.pillar]: current[notification.pillar] + 1,
            }));
          }
          setLatestIncoming(notification);

          const now = Date.now();
          if (soundEnabledRef.current && now - lastSoundAtRef.current > 2200) {
            lastSoundAtRef.current = now;
            playNotificationSound();
          }
        }
      )
      .subscribe((status) => {
        if (!alive) return;
        setConnectionOrganizationId(activeOrganizationId);
        if (status === "SUBSCRIBED") {
          setConnectionState("live");
          setConnectionMessage(null);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnectionState("offline");
          setConnectionMessage("Realtime disconnected. Reconnecting automatically…");
        } else {
          setConnectionState("connecting");
          setConnectionMessage(null);
        }
      });

    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [organizationId, playNotificationSound]);

  const toggleSound = useCallback(() => {
    const next = !soundEnabledRef.current;
    soundEnabledRef.current = next;
    setSoundEnabled(next);
    if (next) {
      // This click is a user gesture, so browsers allow the audio context to start.
      playNotificationSound();
    }
  }, [playNotificationSound]);

  const markRead = useCallback(async (id: string) => {
    if (!organizationId || !SUPABASE_CONFIGURED) return;
    const existing = notifications.find((item) => item.id === id);
    if (!existing || !existing.is_new) return;

    const readAt = new Date().toISOString();
    setNotifications((current) =>
      current.map((item) => item.id === id ? { ...item, is_new: false, read_at: readAt } : item)
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    setUnreadCountsByPillar((current) => ({
      ...current,
      [existing.pillar]: Math.max(0, current[existing.pillar] - 1),
    }));

    const supabase = createClient();
    const { error } = await supabase
      .from("intelligence_notifications")
      .update({ is_new: false, read_at: readAt })
      .eq("organization_id", organizationId)
      .eq("id", id);
    if (error) {
      setNotifications((current) =>
        current.map((item) => item.id === id ? { ...item, is_new: true, read_at: null } : item)
      );
      setUnreadCount((count) => count + 1);
      setUnreadCountsByPillar((current) => ({
        ...current,
        [existing.pillar]: current[existing.pillar] + 1,
      }));
      console.error("[RivalMap] Could not mark notification as read.", error.message);
    }
  }, [notifications, organizationId]);

  const markAllRead = useCallback(async () => {
    if (!organizationId || !SUPABASE_CONFIGURED || unreadCount === 0) return;
    const readAt = new Date().toISOString();
    const previousUnread = unreadCount;
    const previousPillarUnread = unreadCountsByPillar;
    setNotifications((current) =>
      current.map((item) => item.is_new ? { ...item, is_new: false, read_at: readAt } : item)
    );
    setUnreadCount(0);
    setUnreadCountsByPillar({ digital: 0, industrial: 0, operational: 0 });

    const supabase = createClient();
    const { error } = await supabase
      .from("intelligence_notifications")
      .update({ is_new: false, read_at: readAt })
      .eq("organization_id", organizationId)
      .eq("is_new", true);
    if (error) {
      setUnreadCount(previousUnread);
      setUnreadCountsByPillar(previousPillarUnread);
      setNotifications((current) =>
        current.map((item) => item.read_at === readAt ? { ...item, is_new: true, read_at: null } : item)
      );
      console.error("[RivalMap] Could not mark notifications as read.", error.message);
    }
  }, [organizationId, unreadCount, unreadCountsByPillar]);

  const dismissIncoming = useCallback(() => {
    setLatestIncoming(null);
    setLatestIncomingOrganizationId(null);
  }, []);

  const hasActiveWorkspace = SUPABASE_CONFIGURED && !!organizationId;
  const workspaceNotifications = hasActiveWorkspace && dataOrganizationId === organizationId ? notifications : [];
  const workspaceUnreadCount = hasActiveWorkspace && dataOrganizationId === organizationId ? unreadCount : 0;
  const workspaceUnreadCountsByPillar: PillarUnreadCounts =
    hasActiveWorkspace && dataOrganizationId === organizationId
      ? unreadCountsByPillar
      : { digital: 0, industrial: 0, operational: 0 };
  const workspaceCompetitorsById =
    hasActiveWorkspace && dataOrganizationId === organizationId ? competitorsById : {};
  const workspaceConnectionState: ConnectionState = !hasActiveWorkspace
    ? "offline"
    : connectionOrganizationId === organizationId
      ? connectionState
      : "connecting";
  const workspaceConnectionMessage = !SUPABASE_CONFIGURED
    ? "Supabase is not configured in the frontend environment."
    : !organizationId
      ? "Your workspace could not be resolved."
      : connectionOrganizationId === organizationId
        ? connectionMessage
        : null;
  const workspaceLatestIncoming = hasActiveWorkspace && latestIncomingOrganizationId === organizationId
    ? latestIncoming
    : null;

  const value = useMemo<NotificationContextValue>(() => ({
    notifications: workspaceNotifications,
    competitorsById: workspaceCompetitorsById,
    unreadCountsByPillar: workspaceUnreadCountsByPillar,
    unreadCount: workspaceUnreadCount,
    connectionState: workspaceConnectionState,
    connectionMessage: workspaceConnectionMessage,
    soundEnabled,
    isOpen,
    latestIncoming: workspaceLatestIncoming,
    setIsOpen,
    toggleSound,
    markRead,
    markAllRead,
    dismissIncoming,
  }), [
    workspaceNotifications,
    workspaceCompetitorsById,
    workspaceUnreadCountsByPillar,
    workspaceUnreadCount,
    workspaceConnectionState,
    workspaceConnectionMessage,
    soundEnabled,
    isOpen,
    workspaceLatestIncoming,
    toggleSound,
    markRead,
    markAllRead,
    dismissIncoming,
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

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  startLeft: number;
  startTop: number;
};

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
    soundEnabled,
    isOpen,
    latestIncoming,
    setIsOpen,
    toggleSound,
    markRead,
    markAllRead,
    dismissIncoming,
  } = useNotificationContext();

  const [position, setPosition] = useState<BubblePosition | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });
  const dragState = useRef<DragState | null>(null);
  const didDrag = useRef(false);

  useEffect(() => {
    const updateViewport = () => {
      const nextViewport = { width: window.innerWidth, height: window.innerHeight };
      setViewport(nextViewport);
      setPosition((current) => current ? clampPosition(current, nextViewport) : null);
    };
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

  const onPointerUp = () => {
    dragState.current = null;
  };

  const toggleTray = () => {
    if (didDrag.current) {
      didDrag.current = false;
      return;
    }
    const next = !isOpen;
    setIsOpen(next);
    if (next) dismissIncoming();
  };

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
                  New {pillarLabel(latestIncoming.pillar)} intelligence
                </span>
              </div>
              <p className="line-clamp-2 text-[12px] font-extrabold leading-snug text-gray-900">
                {latestIncoming.title}
              </p>
              {latestIncoming.summary && (
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-gray-500">
                  {latestIncoming.summary}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={dismissIncoming}
              aria-label="Dismiss new notification"
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {isOpen && (
        <section
          className="fixed z-[80] flex max-h-[min(780px,calc(100vh-48px))] w-[min(820px,calc(100vw-48px))] flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-[0_32px_100px_rgba(17,24,39,0.28)]"
          style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}
          aria-label="Intelligence notifications dialog" role="dialog" aria-modal="true"
        >
          <header className="border-b border-gray-100 bg-white px-6 pb-5 pt-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-[13px] font-extrabold text-gray-900">Intelligence alerts</h2>
                    <p className="mt-0.5 text-[10px] font-semibold text-gray-400">
                      {connectionState === "live" ? "Live updates enabled" : connectionState === "connecting" ? "Connecting to live feed…" : "Live feed disconnected"}
                    </p>
                  </div>
                </div>
                {connectionMessage && (
                  <p className="mt-2 text-[10px] leading-relaxed text-amber-700">{connectionMessage}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleSound}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition-colors ${
                  soundEnabled
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
                title={soundEnabled ? "Turn alert sound off" : "Enable sound for incoming alerts"}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                {soundEnabled ? "Sound on" : "Enable sound"}
              </button>
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-bold text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {notifications.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Bell className="mx-auto h-6 w-6 text-gray-200" />
                <p className="mt-2 text-[12px] font-extrabold text-gray-700">You’re all caught up</p>
                <p className="mt-1 text-[11px] text-gray-400">New technology and industrial findings will appear here.</p>
              </div>
            ) : notifications.map((notification) => (
              <article
                key={notification.id}
                className={`border-b border-gray-100 px-6 py-4 transition-colors hover:bg-gray-50/80 ${
                  notification.is_new ? "bg-violet-50/35" : "bg-white"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    notification.pillar === "industrial"
                      ? "bg-amber-50 text-amber-700"
                      : notification.pillar === "operational"
                        ? "bg-sky-50 text-sky-700"
                        : "bg-violet-50 text-violet-700"
                  }`}>
                    <PillarIcon pillar={notification.pillar} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">
                        {pillarLabel(notification.pillar)}
                      </span>
                      {notification.label === "new" && (
                        <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-violet-700">
                          New
                        </span>
                      )}
                      {notification.is_new && <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />}
                    </div>
                    <button
                      type="button"
                      onClick={() => void markRead(notification.id)}
                      className="mt-1 block w-full text-left text-[13px] font-extrabold leading-snug text-gray-900 hover:text-violet-700"
                    >
                      {notification.title}
                    </button>
                    {notification.summary && (
                      <p className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-gray-500">
                        {notification.summary}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[9px] font-medium text-gray-400">{formatTime(notification.created_at)}</span>
                      {notification.source_url && (
                        <a
                          href={notification.source_url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => void markRead(notification.id)}
                          className="inline-flex items-center gap-1 text-[9px] font-bold text-violet-600 hover:text-violet-800"
                        >
                          Source <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <footer className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-6 py-3">
            <span className="text-[9px] font-semibold text-gray-400">
              {unreadCount > 0 ? unreadCount + " unread" : "All caught up"} · {notifications.length} recent
            </span>
            <span className={`inline-flex items-center gap-1 text-[9px] font-bold ${
              connectionState === "live" ? "text-emerald-600" : "text-gray-400"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${
                connectionState === "live" ? "bg-emerald-500" : "bg-gray-300"
              }`} />
              {connectionState === "live" ? "Live" : "Offline"}
            </span>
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
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-black text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
        {connectionState === "live" && (
          <span className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full border border-violet-700 bg-emerald-300" />
        )}
      </button>
    </>
  );
}

type FeedFilter = "all" | "digital" | "industrial" | "operational";

function eventMeaning(eventType: string) {
  const meanings: Record<string, string> = {
    technology_change: "A monitored web asset changed its detected technology stack.",
    new_finding: "A new intelligence finding was recorded. Inferred findings should be treated as leads, not confirmed facts.",
    industrial_facility_discovered: "A potential or supported facility was identified from a source.",
    industrial_equipment_discovered: "Industrial equipment was found in the monitored company's footprint.",
    industrial_evidence_added: "New source evidence was attached to an industrial capability or equipment record.",
  };
  return meanings[eventType] ?? "A new intelligence record was added to the monitored company workspace.";
}

export function TechnologyNotificationFeed() {
  const { notifications, competitorsById, unreadCountsByPillar, connectionState, unreadCount, markRead } = useNotificationContext();
  const [filter, setFilter] = useState<FeedFilter>("all");

  const filteredNotifications = notifications.filter((item) => {
    if (filter === "digital") return item.pillar === "digital";
    if (filter === "industrial") return item.pillar === "industrial";
    if (filter === "operational") return item.pillar === "operational";
    return true;
  });
  const items = filter === "all"
    ? (["digital", "industrial", "operational"] as const)
        .flatMap((pillar) => filteredNotifications
          .filter((item) => item.pillar === pillar)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 3))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 8)
    : filteredNotifications.slice(0, 8);

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Activity className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[13px] font-extrabold text-gray-900">Live competitive signals</h2>
              <p className="mt-0.5 text-[10px] font-medium text-gray-400">
                Digital footprint, industrial capacity, and operational intelligence — separated by pillar
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-gray-50 p-1">
          {([
            ["all", "All", unreadCount],
            ["digital", "Digital", unreadCountsByPillar.digital],
            ["industrial", "Industrial", unreadCountsByPillar.industrial],
            ["operational", "Operational", unreadCountsByPillar.operational],
          ] as const).map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-md px-2.5 py-1.5 text-[10px] font-extrabold transition-colors ${
                filter === value ? "bg-white text-violet-700 shadow-sm" : "text-gray-500 hover:text-gray-800"
              }`}
            >
              <span>{label}</span>
              <span className="ml-1 rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] tabular-nums text-gray-500">{count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-50 px-5 py-2.5">
        <div>
          <span className="block text-[10px] font-semibold text-gray-500">
            {unreadCount > 0 ? unreadCount.toLocaleString() + " unread workspace alerts" : "No unread alerts"}
          </span>
          <span className="mt-0.5 block text-[9px] text-gray-400">
            Digital = website stack and changes · Industrial = facilities and equipment · Operational = how a company operates
          </span>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider ${
          connectionState === "live" ? "text-emerald-600" : "text-gray-400"
        }`}>
          <span className={`h-1.5 w-1.5 rounded-full ${
            connectionState === "live" ? "bg-emerald-500" : "bg-gray-300"
          }`} />
          {connectionState === "live" ? "Live" : connectionState === "connecting" ? "Connecting" : "Offline"}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <Cpu className="mx-auto h-6 w-6 text-gray-200" />
          <p className="mt-2 text-[12px] font-bold text-gray-700">No {filter === "all" ? "recent" : filter} alerts in this feed window</p>
          <p className="mt-1 text-[10px] text-gray-400">
            {connectionState === "live"
              ? "The Realtime channel is connected. Review the matching inventory below; new inserts will appear here."
              : "The live feed is reconnecting. Existing company inventory remains available below."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-50">
          {items.map((item) => {
            const company = competitorsById[item.competitor_id];
            return (
            <article key={item.id} className={`flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-gray-50/70 ${
              item.is_new ? "bg-violet-50/25" : ""
            }`}>
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                item.pillar === "industrial" ? "bg-amber-50 text-amber-700" : item.pillar === "operational" ? "bg-sky-50 text-sky-700" : "bg-violet-50 text-violet-700"
              }`}>
                <PillarIcon pillar={item.pillar} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">
                    {pillarLabel(item.pillar)}
                  </span>
                  {item.label === "new" && (
                    <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[8px] font-black uppercase text-violet-700">
                      New
                    </span>
                  )}
                  {company && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold text-gray-600">{company.name}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => void markRead(item.id)}
                  className="mt-1 block text-left text-[11px] font-extrabold text-gray-900 hover:text-violet-700"
                >
                  {item.title}
                </button>
                {item.summary && <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-gray-500">{item.summary}</p>}
                <p className="mt-1 text-[10px] leading-relaxed text-gray-400">{eventMeaning(item.event_type)}</p>
                <div className="mt-1.5 flex items-center gap-3">
                  {company?.domain && <span className="truncate text-[9px] font-medium text-gray-400">{company.domain}</span>}
                  <span className="text-[9px] font-medium text-gray-400">{formatTime(item.created_at)}</span>
                  {item.source_url && (
                    <a href={item.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[9px] font-bold text-violet-600 hover:text-violet-800">
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
              {item.is_new && <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />}
            </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
