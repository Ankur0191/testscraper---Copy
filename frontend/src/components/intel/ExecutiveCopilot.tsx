"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  BrainCircuit,
  Check,
  ChevronRight,
  CirclePlus,
  Copy,
  ClipboardList,
  ExternalLink,
  FileSearch,
  History,
  LoaderCircle,
  Search,
  ScanSearch,
  Send,
  Sparkles,
  SquarePen,
  X,
} from "lucide-react";
import type { IntelligenceSignal } from "@/lib/types";
import {
  getRivalMapConversation,
  listRivalMapConversations,
  sendRivalMapChat,
  type RivalMapCitation,
  type RivalMapScreenContext,
  type RivalMapSuggestedAction,
  type RivalMapConversationSummary,
  type RivalMapStoredMessage,
} from "@/lib/ai/rivalmap-ai";

type CompetitorEntry = {
  id: string;
  slug: string;
  name: string;
  signalCount: number;
  growthLabel?: string | null;
  growthPositive?: boolean | null;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: RivalMapCitation[];
  answerMode?: "evidence" | "general" | "mixed";
  mode?: "chat" | "investigate";
  followups?: string[];
  actions?: RivalMapSuggestedAction[];
  screenContext?: RivalMapScreenContext | null;
  createdAt?: string;
};

type Props = {
  userName: string | null;
  intelligence: IntelligenceSignal[];
  recentSignals: IntelligenceSignal[];
  themeCounts: [string, number][];
  competitorRows: CompetitorEntry[];
  geographyCounts: [string, number][];
  onSelectCompetitor: (name: string) => void;
  onOpenExplorer: () => void;
  hideLauncher?: boolean;
};

type CopilotLaunchDetail = {
  mode?: "chat" | "investigate";
  prompt?: string;
  screen_context?: RivalMapScreenContext | null;
  auto_send?: boolean;
};

const STARTER_PROMPTS = [
  "What changed across my competitors recently?",
  "Compare hiring activity across competitors",
  "Which risks deserve executive attention?",
];

function resolveNavigationCommand(message: string): { href: string } | null {
  const match = message.trim().match(/^(?:please\s+)?(?:(?:can|could) you\s+)?(?:take me to|go to|open|navigate to|switch to|show me)\s+(?:the\s+)?(.+?)\s*[.!?]*$/i);
  if (!match) return null;
  const target = match[1].trim().toLowerCase().replace(/\s+/g, " ");
  const routes: Record<string, string> = {
    "dashboard": "/",
    "executive briefing": "/",
    "home": "/",
    "competitors": "/competitors",
    "competitor intelligence": "/competitors",
    "financials": "/financials",
    "financial intelligence": "/financials",
    "finance": "/financials",
    "news": "/news",
    "market developments": "/news",
    "acquisitions": "/news",
    "mergers": "/news",
    "hiring": "/hiring",
    "workforce": "/hiring",
    "talent": "/hiring",
    "technology": "/technology",
    "digital and technology": "/technology",
    "governance": "/governance",
    "leadership": "/governance",
    "strategy canvas": "/canvas",
    "leap strategy": "/canvas",
    "settings": "/settings",
    "team": "/team",
    "team and permissions": "/team",
  };
  const href = routes[target];
  return href ? { href } : null;
}

function getGreetingPeriod(): "morning" | "afternoon" | "evening" {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

function formatRelativeDate(value?: string | null): string {
  if (!value) return "No messages yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function normalizeStoredMessage(message: RivalMapStoredMessage, index: number): ChatMessage {
  const citations: RivalMapCitation[] = (message.citations || []).map((item, citationIndex) => {
    const source = item.source || {};
    return {
      citation: source.citation || `S${item.citation_index || citationIndex + 1}`,
      title: source.title || null,
      source_table: source.source_table || null,
      source_record_id: source.source_record_id || null,
      competitor_id: source.competitor_id || null,
      source_name: source.source_name || null,
      url: source.url || null,
      published_at: source.published_at || null,
      pillar_slugs: source.pillar_slugs || [],
      score: Number(item.score ?? source.score ?? 0),
      excerpt: item.quote || "",
      metadata: source.metadata || {},
    };
  });
  return {
    id: message.id || String(index),
    role: message.role === "user" ? "user" : "assistant",
    content: message.content,
    citations,
    answerMode: message.answer_mode || undefined,
    mode: message.retrieval_metadata?.mode || (message.retrieval_metadata?.intent === "investigate" ? "investigate" : "chat"),
    followups: message.retrieval_metadata?.suggested_followups || [],
    actions: message.retrieval_metadata?.suggested_actions || [],
    screenContext: message.retrieval_metadata?.screen_context || null,
    createdAt: message.created_at,
  };
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokenPattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[S\d+\]|https?:\/\/[^\s)]+)/g;
  return text.split(tokenPattern).filter(Boolean).map((part, index) => {
    const key = keyPrefix + "-" + index;
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key} className="font-semibold text-[var(--text-primary)]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={key} className="italic text-[var(--text-primary)]">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={key} className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[0.92em] text-[var(--accent-secondary)]">{part.slice(1, -1)}</code>;
    }
    if (/^\[S\d+\]$/.test(part)) {
      return <span key={key} className="mx-0.5 inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--ai-soft)] px-1.5 py-0.5 align-baseline text-[11px] font-semibold text-[var(--ai-ink)]">{part}</span>;
    }
    if (/^https?:\/\//.test(part)) {
      return <a key={key} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-[var(--accent-secondary)] underline decoration-cyan-200/40 underline-offset-2 hover:text-[var(--accent-secondary)]">{part}</a>;
    }
    return part;
  });
}

function MarkdownAnswer({ content }: { content: string }) {
  const lines = content.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let index = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const value = paragraph.join(" ").trim();
    if (value) {
      blocks.push(<p key={"p-" + index++} className="mb-4 last:mb-0 leading-[1.8] text-[15px] text-[var(--text-primary)] sm:text-[16px]">{renderInline(value, "p" + index)}</p>);
    }
    paragraph = [];
  };

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      flushParagraph();
      index += 1;
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      const className = level === 1
        ? "mb-3 mt-6 text-[22px] font-semibold tracking-tight text-[var(--text-primary)] first:mt-0"
        : level === 2
          ? "mb-2.5 mt-6 text-[19px] font-semibold tracking-tight text-[var(--text-primary)] first:mt-0"
          : "mb-2 mt-5 text-[16px] font-semibold text-[var(--text-primary)] first:mt-0";
      blocks.push(<h3 key={"h-" + index} className={className}>{renderInline(heading[2], "h" + index)}</h3>);
      index += 1;
      continue;
    }
    if (/^([-*_])\1\1+$/.test(line)) {
      flushParagraph();
      blocks.push(<hr key={"hr-" + index} className="my-5 border-[var(--border)]"/>);
      index += 1;
      continue;
    }
    const unordered = line.match(/^[-*•]\s+(.+)$/);
    const ordered = line.match(/^\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph();
      const orderedList = Boolean(ordered);
      const items: string[] = [];
      while (index < lines.length) {
        const current = lines[index].trim();
        const match = current.match(orderedList ? /^\d+[.)]\s+(.+)$/ : /^[-*•]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      const List = orderedList ? "ol" : "ul";
      blocks.push(
        <List key={"list-" + index} className={`mb-4 space-y-2.5 pl-6 text-[15px] leading-[1.75] text-[var(--text-primary)] marker:text-[var(--ai)] sm:text-[16px] ${orderedList ? "list-decimal" : "list-disc"}`}>
          {items.map((item, itemIndex) => <li key={itemIndex} className="pl-1">{renderInline(item, "l" + index + "-" + itemIndex)}</li>)}
        </List>,
      );
      continue;
    }
    paragraph.push(line);
    index += 1;
  }
  flushParagraph();
  return <div className="min-w-0 break-words">{blocks}</div>;
}

function EvidenceCard({
  citation,
  onOpen,
}: {
  citation: RivalMapCitation;
  onOpen: (citation: RivalMapCitation) => void;
}) {
  return (
    <div className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition hover:border-[var(--ai)] hover:bg-[var(--surface-subtle)]">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ai-soft)] text-xs font-semibold text-[var(--ai-ink)]">{citation.citation}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-secondary)]">
            <span>{citation.source_name || citation.source_table || "RivalMap source"}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(citation.published_at)}</span>
          </div>
          <p className="mt-1.5 text-[13px] font-medium leading-5 text-[var(--text-primary)]">{citation.title || "Untitled source"}</p>
          {citation.excerpt && <p className="mt-2 line-clamp-3 text-[12px] leading-[1.65] text-[var(--text-secondary)]">{citation.excerpt}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {(citation.pillar_slugs || []).slice(0, 2).map((pillar) => (
              <span key={pillar} className="rounded-md bg-[var(--surface-subtle)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">{pillar.replaceAll("-", " ")}</span>
            ))}
            {citation.url && (
              <a href={citation.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ai-ink)] hover:text-[var(--text-primary)]">
                Source <ExternalLink className="h-3 w-3"/>
              </a>
            )}
          </div>
          <button type="button" onClick={() => onOpen(citation)} className="mt-2 text-[11px] font-medium text-[var(--accent-secondary)] opacity-80 transition hover:text-[var(--accent-secondary)]">
            Open in Intelligence Explorer
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ExecutiveCopilot({
  userName,
  intelligence,
  recentSignals,
  themeCounts,
  competitorRows,
  geographyCounts,
  onSelectCompetitor,
  onOpenExplorer,
  hideLauncher = false,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [chatMode, setChatMode] = useState<"chat" | "investigate">("chat");
  const [sendingMode, setSendingMode] = useState<"chat" | "investigate">("chat");
  const [screenContext, setScreenContext] = useState<RivalMapScreenContext | null>(null);
  const [pendingScreenLaunch, setPendingScreenLaunch] = useState<CopilotLaunchDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<RivalMapConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const activeConversationRef = useRef<string | null>(null);
  const requestInFlightRef = useRef(false);
  const router = useRouter();

  const latestEvidence = useMemo(() => {
    const latestAssistant = [...messages].reverse().find((message) => message.role === "assistant" && message.citations.length > 0);
    return latestAssistant?.citations || [];
  }, [messages]);

  const filteredConversations = useMemo(() => {
    const value = historySearch.trim().toLowerCase();
    if (!value) return conversations;
    return conversations.filter((item) => item.title.toLowerCase().includes(value));
  }, [conversations, historySearch]);

  const contextSummary = useMemo(() => {
    const names = competitorRows.map((item) => item.name).filter(Boolean);
    return names.length ? names.slice(0, 5).join(" · ") : "Workspace intelligence";
  }, [competitorRows]);

  useEffect(() => {
    const handleOpenCopilot = (event: Event) => {
      const detail = (event as CustomEvent<CopilotLaunchDetail>).detail || {};
      setScreenContext(detail.screen_context || null);
      setPendingScreenLaunch(detail.auto_send && detail.prompt ? detail : null);
      if (detail.mode === "investigate") {
        setChatMode("investigate");
        setQuestion(detail.prompt || "");
      } else {
        setChatMode("chat");
        setQuestion("");
      }
      setIsOpen(true);
    };
    window.addEventListener("rivalmap:open-copilot", handleOpenCopilot);
    return () => window.removeEventListener("rivalmap:open-copilot", handleOpenCopilot);
  }, []);

  const refreshConversationList = useCallback(async (preferredId?: string) => {
    try {
      const list = await listRivalMapConversations();
      setConversations(list);
      if (preferredId) {
        activeConversationRef.current = preferredId;
        setActiveConversationId(preferredId);
      }
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Conversation history is unavailable.");
    }
  }, []);

  const openConversation = async (conversationId: string) => {
    if (requestInFlightRef.current) return;
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const detail = await getRivalMapConversation(conversationId);
      const restored = (detail.messages || []).map(normalizeStoredMessage);
      activeConversationRef.current = conversationId;
      setActiveConversationId(conversationId);
      setMessages(restored);
      setScreenContext([...restored].reverse().find((message) => message.screenContext)?.screenContext || null);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "This conversation could not be opened.");
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !requestInFlightRef.current) setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);

    let cancelled = false;
    const restore = async () => {
      setIsLoadingHistory(true);
      setHistoryError(null);
      try {
        const list = await listRivalMapConversations();
        if (cancelled) return;
        setConversations(list);
        const preferredId = activeConversationRef.current || list[0]?.id;
        if (preferredId) {
          const detail = await getRivalMapConversation(preferredId);
          if (cancelled) return;
          activeConversationRef.current = preferredId;
          setActiveConversationId(preferredId);
          const restored = (detail.messages || []).map(normalizeStoredMessage);
          setMessages(restored);
          setScreenContext([...restored].reverse().find((message) => message.screenContext)?.screenContext || null);
        } else {
          setMessages([]);
          setScreenContext(null);
          setActiveConversationId(null);
          activeConversationRef.current = null;
        }
      } catch (error) {
        if (!cancelled) setHistoryError(error instanceof Error ? error.message : "Conversation history could not be loaded.");
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    };
    void restore();
    const focusTimer = window.setTimeout(() => composerRef.current?.focus(), 120);
    return () => {
      cancelled = true;
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages, isSending]);

  const startNewConversation = () => {
    if (requestInFlightRef.current) return;
    activeConversationRef.current = null;
    setActiveConversationId(null);
    setMessages([]);
    setQuestion("");
    setChatMode("chat");
    setScreenContext(null);
    setPendingScreenLaunch(null);
    setHistoryError(null);
    composerRef.current?.focus();
  };

  const selectEvidence = (citation: RivalMapCitation) => {
    const competitor = competitorRows.find((item) => item.id === citation.competitor_id);
    if (competitor) onSelectCompetitor(competitor.name);
    onOpenExplorer();
  };

  const sendMessage = useCallback(async (
    messageText: string,
    requestMode: "chat" | "investigate",
    requestScreenContext?: RivalMapScreenContext | null,
  ) => {
    const cleanQuestion = messageText.trim();
    if (!cleanQuestion || requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    setIsSending(true);
    setSendingMode(requestMode);
    setQuestion("");
    setChatMode("chat");
    setScreenContext(requestScreenContext || null);

    const userMessage: ChatMessage = {
      id: "user-" + Date.now(),
      role: "user",
      content: cleanQuestion,
      citations: [],
      mode: requestMode,
      screenContext: requestScreenContext || null,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, userMessage]);

    try {
      const normalized = cleanQuestion.toLowerCase();
      const selectedCompetitorIds = competitorRows
        .filter((entry) => entry.id && normalized.includes(entry.name.toLowerCase()))
        .map((entry) => entry.id);
      const response = await sendRivalMapChat({
        message: cleanQuestion,
        mode: requestMode,
        screen_context: requestScreenContext || null,
        conversation_id: activeConversationRef.current,
        competitor_ids: selectedCompetitorIds,
      });
      activeConversationRef.current = response.conversation_id;
      setActiveConversationId(response.conversation_id);
      const assistantMessage: ChatMessage = {
        id: response.message_id,
        role: "assistant",
        content: response.answer,
        citations: response.citations || [],
        answerMode: response.answer_mode,
        mode: response.mode || requestMode,
        followups: response.suggested_followups || [],
        actions: response.suggested_actions || [],
        screenContext: requestScreenContext || null,
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
      void refreshConversationList(response.conversation_id);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          id: "error-" + Date.now(),
          role: "assistant",
          content: error instanceof Error ? error.message : "RivalMap AI could not complete this request.",
          citations: [],
          answerMode: "general",
          mode: requestMode,
        },
      ]);
    } finally {
      requestInFlightRef.current = false;
      setIsSending(false);
      window.setTimeout(() => composerRef.current?.focus(), 80);
    }
  }, [competitorRows, refreshConversationList]);

  const submitQuestion = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const navigation = resolveNavigationCommand(question);
    if (navigation) {
      setQuestion("");
      setChatMode("chat");
      setIsOpen(false);
      router.push(navigation.href);
      return;
    }
    await sendMessage(question, chatMode, chatMode === "investigate" ? screenContext : null);
  };

  const runSuggestedAction = (action: RivalMapSuggestedAction) => {
    if (action.kind === "navigate") {
      setIsOpen(false);
      if (action.target && action.target.startsWith("/") && /^\/(?:financials|hiring|news|technology|governance|competitors|canvas|settings|team|pillars\/[a-z0-9-]+)?$/.test(action.target)) {
        router.push(action.target);
      } else if (action.target && /^[a-z0-9-]+$/.test(action.target) && action.target !== "explorer") {
        router.push("/pillars/" + encodeURIComponent(action.target));
      } else {
        onOpenExplorer();
      }
      return;
    }
    if (action.prompt) {
      void sendMessage(action.prompt, action.kind, action.kind === "investigate" ? screenContext : null);
    }
  };

  useEffect(() => {
    if (!isOpen || isLoadingHistory || isSending || !pendingScreenLaunch?.auto_send || !pendingScreenLaunch.prompt) return;
    const timer = window.setTimeout(() => {
      const launch = pendingScreenLaunch;
      setPendingScreenLaunch(null);
      void sendMessage(launch.prompt || "Explain this screen.", "investigate", launch.screen_context || null);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen, isLoadingHistory, isSending, pendingScreenLaunch, sendMessage]);

  const copyMessage = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      window.setTimeout(() => setCopiedMessageId(null), 1600);
    } catch {
      setCopiedMessageId(null);
    }
  };

  return (
    <>
      {!hideLauncher && (
      <motion.button
        type="button"
        onClick={() => setIsOpen(true)}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.99 }}
        className="group relative flex min-h-[112px] w-full items-center justify-between gap-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-5 text-left shadow-[var(--card-shadow)] transition hover:border-[var(--accent)]/50 hover:shadow-lg sm:px-6"
        aria-haspopup="dialog"
        aria-label="Open RivalMap AI in full screen"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: "radial-gradient(ellipse at 92% 0%, color-mix(in srgb, var(--ai) 13%, transparent), transparent 34%), radial-gradient(ellipse at 0% 100%, color-mix(in srgb, var(--accent-secondary) 9%, transparent), transparent 36%)" }}/>
        <div className="relative flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--ai)] bg-[var(--ai-soft)] text-[var(--ai)]">
            <BrainCircuit className="h-6 w-6"/>
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">RivalMap AI</span>
              <span className="rounded-full border border-[var(--border)] bg-[var(--status-positive-soft)] px-2.5 py-1 text-[10px] font-medium text-[var(--status-positive)]">Executive Copilot</span>
            </span>
            <span className="mt-1.5 block text-[13px] text-[var(--text-secondary)]">Continue an investigation or ask a new question.</span>
            <span className="mt-2 block text-[11px] text-[var(--text-muted)]">{competitorRows.length} competitors · {intelligence.length.toLocaleString()} records in view · Click to open full screen</span>
          </span>
        </div>
        <span className="relative flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--action-primary-foreground)] transition group-hover:brightness-110">
          Open Copilot <ArrowUpRight className="h-4 w-4"/>
        </span>
      </motion.button>
      )}

      {isOpen && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          <motion.div
            key="rivalmap-copilot"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[4000] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--background)] text-[var(--text-primary)]"
            role="presentation"
          >
            <header className="relative z-20 flex h-[68px] shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--ai-soft)] text-[var(--ai-ink)]">
                  <BrainCircuit className="h-5 w-5"/>
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[17px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[18px]">
                      Good {getGreetingPeriod()}, {userName?.trim() || "there"}
                    </h2>
                    <span className="hidden rounded-full border border-[var(--border)] bg-[var(--ai-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ai-ink)] sm:inline-flex">Executive Copilot</span>
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">RivalMap AI · {contextSummary}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {(recentSignals.length > 0 || themeCounts.length > 0 || geographyCounts.length > 0) && (
                  <span className="hidden text-[11px] text-[var(--text-muted)] lg:inline">{recentSignals.length.toLocaleString()} recent records · {themeCounts.length} categories · {geographyCounts.length} markets</span>
                )}
                <button type="button" onClick={() => setIsOpen(false)} aria-label="Close Copilot" className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]">
                  <X className="h-4 w-4"/>
                </button>
              </div>
            </header>

            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_300px]">
              <aside className="hidden min-h-0 flex-col border-r border-[var(--border)] bg-[var(--surface-muted)] lg:flex">
                <div className="p-4">
                  <button type="button" onClick={startNewConversation} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ai)] px-3 text-[12px] font-semibold text-[var(--action-primary-foreground)] transition hover:bg-[var(--ai-soft)]">
                    <SquarePen className="h-4 w-4"/> New conversation
                  </button>
                  <label className="mt-4 flex h-10 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--text-secondary)]">
                    <Search className="h-3.5 w-3.5 shrink-0"/>
                    <input value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder="Search conversations" className="min-w-0 flex-1 bg-transparent text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"/>
                  </label>
                </div>
                <div className="flex items-center gap-2 px-4 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  <History className="h-3.5 w-3.5"/> Recent conversations
                </div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-4">
                  {filteredConversations.map((conversation) => {
                    const active = conversation.id === activeConversationId;
                    return (
                      <button key={conversation.id} type="button" onClick={() => void openConversation(conversation.id)} className={`w-full rounded-lg px-3 py-3 text-left transition ${active ? "bg-[var(--ai-soft)] text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"}`}>
                        <span className="block truncate text-[12px] font-medium">{conversation.title || "New conversation"}</span>
                        <span className="mt-1 block text-[10px] text-[var(--text-muted)]">{formatRelativeDate(conversation.last_message_at || conversation.updated_at)}</span>
                      </button>
                    );
                  })}
                  {!filteredConversations.length && !isLoadingHistory && (
                    <p className="px-3 py-5 text-[11px] leading-relaxed text-[var(--text-muted)]">{historySearch ? "No conversations match that search." : "Your conversations will appear here."}</p>
                  )}
                </div>
                <div className="border-t border-[var(--border)] p-4 text-[10px] leading-relaxed text-[var(--text-muted)]">
                  Conversations and saved context are private to your account within this workspace.
                </div>
              </aside>

              <main className="flex min-h-0 min-w-0 flex-col bg-[var(--background)]">
                <div className="flex h-[54px] shrink-0 items-center justify-between border-b border-[var(--border)] px-4 sm:px-7">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                      {conversations.find((item) => item.id === activeConversationId)?.title || "New conversation"}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Conversation memory is on</p>
                  </div>
                  <button type="button" onClick={startNewConversation} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-[11px] text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] lg:hidden">
                    <CirclePlus className="h-3.5 w-3.5"/> New
                  </button>
                </div>

                <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-7 sm:px-7 lg:px-10">
                  <div className="mx-auto w-full max-w-[900px]">
                    {isLoadingHistory && (
                      <div className="flex items-center gap-3 py-8 text-[13px] text-[var(--text-secondary)]">
                        <LoaderCircle className="h-4 w-4 animate-spin text-[var(--ai)]"/> Restoring your conversation…
                      </div>
                    )}
                    {historyError && (
                      <div className="mb-5 rounded-xl border border-[var(--border)] bg-[var(--status-critical-soft)] px-4 py-3 text-[12px] text-[var(--status-critical)]">{historyError}</div>
                    )}
                    {!messages.length && !isLoadingHistory && (
                      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-[720px] py-8 sm:py-16">
                        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--ai-soft)] text-[var(--ai-ink)]">
                          <Sparkles className="h-6 w-6"/>
                        </div>
                        <h3 className="text-[27px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-[34px]">What would you like to work on?</h3>
                        <p className="mt-3 max-w-[620px] text-[14px] leading-7 text-[var(--text-secondary)]">Ask general business and strategy questions in Chat, or switch on Investigate to search RivalMap records and see supporting sources.</p>
                        <div className="mt-8 grid gap-3 sm:grid-cols-3">
                          {STARTER_PROMPTS.map((prompt) => (
                            <button key={prompt} type="button" onClick={() => { setQuestion(prompt); composerRef.current?.focus(); }} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left text-[12px] leading-5 text-[var(--text-secondary)] transition hover:border-[var(--ai)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]">
                              {prompt}
                              <ChevronRight className="mt-3 h-4 w-4 text-[var(--ai)]"/>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}

                    <div className="space-y-8">
                      <AnimatePresence initial={false}>
                        {messages.map((message) => (
                          <motion.article key={message.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="group">
                            {message.role === "user" ? (
                              <div className="flex justify-end">
                                <div className="max-w-[88%] rounded-2xl rounded-br-md border border-[var(--border)] bg-[var(--accent-soft)] px-4 py-3.5 sm:max-w-[78%] sm:px-5">
                                  {message.mode === "investigate" && (
                                    <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--ai)] bg-[var(--ai-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--ai-ink)]">
                                      <Search className="h-3 w-3"/> Investigate
                                    </span>
                                  )}
                                  {message.screenContext && (
                                    <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                                      <ScanSearch className="h-3 w-3"/> Screen context · {message.screenContext.title || message.screenContext.pathname}
                                    </span>
                                  )}
                                  <MarkdownAnswer content={message.content}/>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start gap-3 sm:gap-4">
                                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--ai-soft)] text-[var(--ai-ink)]">
                                  <BrainCircuit className="h-[18px] w-[18px]"/>
                                </span>
                                <div className="min-w-0 flex-1 pt-0.5">
                                  <div className="mb-3 flex flex-wrap items-center gap-2">
                                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">RivalMap AI</span>
                                    {message.answerMode && (
                                      <span className={`rounded-full border px-2 py-0.5 text-[10px] ${message.answerMode === "evidence" ? "border-[var(--border)] bg-[var(--status-positive-soft)] text-[var(--status-positive)]" : message.answerMode === "mixed" ? "border-[var(--border)] bg-[var(--status-high-soft)] text-[var(--status-high)]" : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-secondary)]"}`}>
                                        {message.answerMode === "evidence" ? "Evidence-backed" : message.answerMode === "mixed" ? "Evidence + context" : "General response"}
                                      </span>
                                    )}
                                  </div>
                                  <MarkdownAnswer content={message.content}/>
                                  {message.citations.length > 0 && (
                                    <div className="mt-5 border-t border-[var(--border)] pt-4">
                                      <div className="mb-3 flex items-center justify-between gap-3">
                                        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Sources used</p>
                                        <span className="text-[10px] text-[var(--text-muted)]">{message.citations.length} linked records</span>
                                      </div>
                                      <div className="grid gap-2 sm:grid-cols-2">
                                        {message.citations.map((citation) => (
                                          <EvidenceCard key={citation.citation + "-" + (citation.source_record_id || citation.source_table || "record")} citation={citation} onOpen={selectEvidence}/>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  {message.actions?.length ? (
                                    <div className="mt-6 border-t border-[var(--border)] pt-4">
                                      <p className="mb-3 text-[12px] font-semibold text-[var(--text-primary)]">Would you like me to…</p>
                                      <div className="flex flex-wrap gap-2">
                                        {message.actions.map((action) => (
                                          <button
                                            key={action.id}
                                            type="button"
                                            disabled={isSending}
                                            onClick={() => runSuggestedAction(action)}
                                            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[12px] font-medium text-[var(--text-secondary)] shadow-[var(--card-shadow)] transition hover:border-[var(--ai)] hover:bg-[var(--ai-soft)] hover:text-[var(--ai-ink)] disabled:cursor-not-allowed disabled:opacity-50"
                                          >
                                            {action.kind === "investigate" ? <Search className="h-3.5 w-3.5"/> : action.kind === "navigate" ? <ArrowUpRight className="h-3.5 w-3.5"/> : <ClipboardList className="h-3.5 w-3.5"/>}
                                            {action.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  ) : message.followups?.length ? (
                                    <div className="mt-5">
                                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Related questions</p>
                                      <div className="flex flex-wrap gap-2">
                                        {message.followups.map((followup) => (
                                          <button key={followup} type="button" disabled={isSending} onClick={() => { setQuestion(followup); setChatMode("investigate"); composerRef.current?.focus(); }} className="rounded-full border border-[var(--border)] bg-[var(--ai-soft)] px-3 py-2 text-[11px] text-[var(--ai-ink)] transition hover:border-[var(--ai)] hover:bg-[var(--ai-soft)] disabled:opacity-50">{followup}</button>
                                        ))}
                                      </div>
                                    </div>
                                  ) : null}
                                  <div className="mt-3 flex items-center gap-1 opacity-70 transition group-hover:opacity-100">
                                    <button type="button" onClick={() => void copyMessage(message)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]">
                                      {copiedMessageId === message.id ? <Check className="h-3.5 w-3.5"/> : <Copy className="h-3.5 w-3.5"/>}
                                      {copiedMessageId === message.id ? "Copied" : "Copy"}
                                    </button>
                                    {message.createdAt && <span className="text-[10px] text-[var(--text-muted)]">{formatRelativeDate(message.createdAt)}</span>}
                                  </div>
                                </div>
                              </div>
                            )}
                          </motion.article>
                        ))}
                      </AnimatePresence>
                    </div>

                    {isSending && (
                      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-7 flex items-center gap-3 pl-1">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ai-soft)] text-[var(--ai-ink)]"><BrainCircuit className="h-4 w-4"/></span>
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                          <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                            <span>{sendingMode === "investigate" ? "Investigating workspace evidence" : "Thinking through your question"}</span>
                            <span className="flex gap-1">
                              {[0, 1, 2].map((dot) => <motion.i key={dot} className="h-1.5 w-1.5 rounded-full bg-[var(--ai)]" animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.16 }}/>)}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 backdrop-blur sm:px-7">
                  <form onSubmit={submitQuestion} className="mx-auto max-w-[900px]">
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--card-shadow)] transition focus-within:border-[var(--ai)] focus-within:ring-2 focus-within:ring-[var(--ai-soft)]">
                      <textarea
                        ref={composerRef}
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            void submitQuestion();
                          }
                        }}
                        rows={2}
                        disabled={isSending}
                        placeholder="Ask RivalMap about your competitive landscape…"
                        className="max-h-36 min-h-[54px] w-full resize-y bg-transparent px-3 py-2 text-[14px] leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-60"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            aria-pressed={chatMode === "investigate"}
                            disabled={isSending}
                            onClick={() => setChatMode((current) => current === "chat" ? "investigate" : "chat")}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition disabled:opacity-50 ${chatMode === "investigate" ? "border-[var(--ai)] bg-[var(--ai-soft)] text-[var(--ai-ink)]" : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:border-[var(--ai)] hover:text-[var(--ai-ink)]"}`}
                          >
                            <Search className="h-3.5 w-3.5"/> Investigate
                          </button>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {chatMode === "investigate" ? "Workspace search and source citations on" : "Chat · General answers, no workspace search"}
                          </p>
                        </div>
                        <button type="submit" disabled={!question.trim() || isSending} className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--ai)] px-4 text-[12px] font-semibold text-[var(--action-primary-foreground)] transition hover:bg-[var(--ai-soft)] disabled:cursor-not-allowed disabled:opacity-35">
                          Send <Send className="h-3.5 w-3.5"/>
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </main>

              <aside className="hidden min-h-0 flex-col border-l border-[var(--border)] bg-[var(--surface-muted)] xl:flex">
                <div className="border-b border-[var(--border)] p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">{screenContext ? "Screen context" : "Workspace context"}</p>
                  <p className="mt-2 text-[14px] font-semibold text-[var(--text-primary)]">{screenContext?.title || "Current investigation"}</p>
                  <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">{screenContext?.pathname || contextSummary}</p>
                  {screenContext?.headings?.length ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {screenContext.headings.slice(0, 5).map((heading) => (
                        <span key={heading} className="rounded-md bg-[var(--surface-subtle)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">{heading}</span>
                      ))}
                    </div>
                  ) : null}
                  {screenContext?.selected_text ? (
                    <p className="mt-3 line-clamp-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">Selected: {screenContext.selected_text}</p>
                  ) : null}
                  {(competitorRows.length > 0 || intelligence.length > 0) && <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                      <p className="text-[10px] text-[var(--text-muted)]">Competitors</p>
                      <p className="mt-1 text-[20px] font-semibold text-[var(--text-primary)]">{competitorRows.length}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                      <p className="text-[10px] text-[var(--text-muted)]">Records in view</p>
                      <p className="mt-1 text-[20px] font-semibold text-[var(--text-primary)]">{intelligence.length.toLocaleString()}</p>
                    </div>
                  </div>}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">Evidence in this thread</p>
                    <span className="text-[10px] text-[var(--ai-ink)]">{latestEvidence.length}</span>
                  </div>
                  {latestEvidence.length ? (
                    <div className="space-y-2">
                      {latestEvidence.map((citation) => (
                        <EvidenceCard key={citation.citation + "-side"} citation={citation} onOpen={selectEvidence}/>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
                      Use Investigate when you want RivalMap to search workspace records and attach sources to an answer.
                    </div>
                  )}
                </div>
                <div className="border-t border-[var(--border)] p-4 text-[10px] leading-relaxed text-[var(--text-muted)]">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]"><FileSearch className="h-3.5 w-3.5 text-[var(--ai)]"/> Evidence stays attached to its answer</div>
                  The assistant can reuse this thread&apos;s sources for follow-up questions and search again when new evidence is needed.
                </div>
              </aside>
            </div>
          </motion.div>
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
