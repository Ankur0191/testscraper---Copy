"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  BrainCircuit,
  Check,
  ChevronRight,
  CirclePlus,
  Copy,
  ExternalLink,
  FileSearch,
  History,
  LoaderCircle,
  Search,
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
  followups?: string[];
  createdAt?: string;
};

type Props = {
  intelligence: IntelligenceSignal[];
  recentSignals: IntelligenceSignal[];
  themeCounts: [string, number][];
  competitorRows: CompetitorEntry[];
  geographyCounts: [string, number][];
  onSelectCompetitor: (name: string) => void;
  onOpenExplorer: () => void;
};

const STARTER_PROMPTS = [
  "What changed across my competitors recently?",
  "Compare hiring activity across competitors",
  "Which risks deserve executive attention?",
];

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
    followups: message.retrieval_metadata?.suggested_followups || [],
    createdAt: message.created_at,
  };
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokenPattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[S\d+\]|https?:\/\/[^\s)]+)/g;
  return text.split(tokenPattern).filter(Boolean).map((part, index) => {
    const key = keyPrefix + "-" + index;
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={key} className="italic text-slate-200">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={key} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.92em] text-cyan-100">{part.slice(1, -1)}</code>;
    }
    if (/^\[S\d+\]$/.test(part)) {
      return <span key={key} className="mx-0.5 inline-flex items-center rounded-md border border-violet-300/25 bg-violet-300/10 px-1.5 py-0.5 align-baseline text-[11px] font-semibold text-violet-200">{part}</span>;
    }
    if (/^https?:\/\//.test(part)) {
      return <a key={key} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-cyan-200 underline decoration-cyan-200/40 underline-offset-2 hover:text-cyan-100">{part}</a>;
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
      blocks.push(<p key={"p-" + index++} className="mb-4 last:mb-0 leading-[1.8] text-[15px] text-slate-200 sm:text-[16px]">{renderInline(value, "p" + index)}</p>);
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
        ? "mb-3 mt-6 text-[22px] font-semibold tracking-tight text-white first:mt-0"
        : level === 2
          ? "mb-2.5 mt-6 text-[19px] font-semibold tracking-tight text-white first:mt-0"
          : "mb-2 mt-5 text-[16px] font-semibold text-slate-100 first:mt-0";
      blocks.push(<h3 key={"h-" + index} className={className}>{renderInline(heading[2], "h" + index)}</h3>);
      index += 1;
      continue;
    }
    if (/^([-*_])\1\1+$/.test(line)) {
      flushParagraph();
      blocks.push(<hr key={"hr-" + index} className="my-5 border-white/10"/>);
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
        <List key={"list-" + index} className={`mb-4 space-y-2.5 pl-6 text-[15px] leading-[1.75] text-slate-200 marker:text-violet-300 sm:text-[16px] ${orderedList ? "list-decimal" : "list-disc"}`}>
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
    <div className="group rounded-xl border border-white/10 bg-white/[0.035] p-3.5 transition hover:border-violet-300/35 hover:bg-white/[0.06]">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-300/10 text-xs font-semibold text-violet-200">{citation.citation}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
            <span>{citation.source_name || citation.source_table || "RivalMap source"}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(citation.published_at)}</span>
          </div>
          <p className="mt-1.5 text-[13px] font-medium leading-5 text-slate-100">{citation.title || "Untitled source"}</p>
          {citation.excerpt && <p className="mt-2 line-clamp-3 text-[12px] leading-[1.65] text-slate-400">{citation.excerpt}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {(citation.pillar_slugs || []).slice(0, 2).map((pillar) => (
              <span key={pillar} className="rounded-md bg-white/[0.05] px-2 py-1 text-[10px] text-slate-400">{pillar.replaceAll("-", " ")}</span>
            ))}
            {citation.url && (
              <a href={citation.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-violet-200 hover:text-white">
                Source <ExternalLink className="h-3 w-3"/>
              </a>
            )}
          </div>
          <button type="button" onClick={() => onOpen(citation)} className="mt-2 text-[11px] font-medium text-cyan-200/80 opacity-80 transition hover:text-cyan-100">
            Open in Intelligence Explorer
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ExecutiveCopilot({
  intelligence,
  recentSignals,
  themeCounts,
  competitorRows,
  geographyCounts,
  onSelectCompetitor,
  onOpenExplorer,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [question, setQuestion] = useState("");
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

  const refreshConversationList = async (preferredId?: string) => {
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
  };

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
          setMessages((detail.messages || []).map(normalizeStoredMessage));
        } else {
          setMessages([]);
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
    setHistoryError(null);
    composerRef.current?.focus();
  };

  const selectEvidence = (citation: RivalMapCitation) => {
    const competitor = competitorRows.find((item) => item.id === citation.competitor_id);
    if (competitor) onSelectCompetitor(competitor.name);
    onOpenExplorer();
  };

  const submitQuestion = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const cleanQuestion = question.trim();
    if (!cleanQuestion || requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    setIsSending(true);
    setQuestion("");
    const userMessage: ChatMessage = {
      id: "user-" + Date.now(),
      role: "user",
      content: cleanQuestion,
      citations: [],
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
        followups: response.suggested_followups || [],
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
        },
      ]);
    } finally {
      requestInFlightRef.current = false;
      setIsSending(false);
      window.setTimeout(() => composerRef.current?.focus(), 80);
    }
  };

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
      <motion.button
        type="button"
        onClick={() => setIsOpen(true)}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.99 }}
        className="group relative flex min-h-[112px] w-full items-center justify-between gap-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-5 text-left shadow-[var(--card-shadow)] transition hover:border-[var(--accent)]/50 hover:shadow-lg sm:px-6"
        aria-haspopup="dialog"
        aria-label="Open RivalMap AI in full screen"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: "radial-gradient(ellipse at 92% 0%, rgba(124,96,255,.16), transparent 34%), radial-gradient(ellipse at 0% 100%, rgba(18,164,179,.10), transparent 36%)" }}/>
        <div className="relative flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-violet-300/30 bg-violet-300/10 text-violet-300">
            <BrainCircuit className="h-6 w-6"/>
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">RivalMap AI</span>
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-600">Executive Copilot</span>
            </span>
            <span className="mt-1.5 block text-[13px] text-[var(--text-secondary)]">Continue an investigation or ask a new question.</span>
            <span className="mt-2 block text-[11px] text-[var(--text-muted)]">{competitorRows.length} competitors · {intelligence.length.toLocaleString()} records in view · Click to open full screen</span>
          </span>
        </div>
        <span className="relative flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[12px] font-semibold text-white transition group-hover:brightness-110">
          Open Copilot <ArrowUpRight className="h-4 w-4"/>
        </span>
      </motion.button>

      {isOpen && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          <motion.div
            key="rivalmap-copilot"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[4000] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#0b1220] text-slate-100"
            role="presentation"
          >
            <header className="relative z-20 flex h-[68px] shrink-0 items-center justify-between border-b border-white/10 bg-[#101a2a] px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-300/10 text-violet-200">
                  <BrainCircuit className="h-5 w-5"/>
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-semibold tracking-tight text-white">RivalMap AI</h2>
                    <span className="hidden rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-0.5 text-[10px] font-medium text-emerald-200 sm:inline-flex">Executive Copilot</span>
                  </div>
                  <p className="truncate text-[11px] text-slate-400">{contextSummary}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] text-slate-500 lg:inline">{recentSignals.length.toLocaleString()} recent records · {themeCounts.length} categories · {geographyCounts.length} markets</span>
                <button type="button" onClick={() => setIsOpen(false)} aria-label="Close Copilot" className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-white/10 hover:text-white">
                  <X className="h-4 w-4"/>
                </button>
              </div>
            </header>

            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_300px]">
              <aside className="hidden min-h-0 flex-col border-r border-white/10 bg-[#0e1726] lg:flex">
                <div className="p-4">
                  <button type="button" onClick={startNewConversation} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-300 px-3 text-[12px] font-semibold text-[#17122d] transition hover:bg-violet-200">
                    <SquarePen className="h-4 w-4"/> New conversation
                  </button>
                  <label className="mt-4 flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-3 text-slate-400">
                    <Search className="h-3.5 w-3.5 shrink-0"/>
                    <input value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder="Search conversations" className="min-w-0 flex-1 bg-transparent text-[11px] text-white outline-none placeholder:text-slate-500"/>
                  </label>
                </div>
                <div className="flex items-center gap-2 px-4 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  <History className="h-3.5 w-3.5"/> Recent conversations
                </div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-4">
                  {filteredConversations.map((conversation) => {
                    const active = conversation.id === activeConversationId;
                    return (
                      <button key={conversation.id} type="button" onClick={() => void openConversation(conversation.id)} className={`w-full rounded-lg px-3 py-3 text-left transition ${active ? "bg-violet-300/10 text-white" : "text-slate-300 hover:bg-white/[0.045] hover:text-white"}`}>
                        <span className="block truncate text-[12px] font-medium">{conversation.title || "New conversation"}</span>
                        <span className="mt-1 block text-[10px] text-slate-500">{formatRelativeDate(conversation.last_message_at || conversation.updated_at)}</span>
                      </button>
                    );
                  })}
                  {!filteredConversations.length && !isLoadingHistory && (
                    <p className="px-3 py-5 text-[11px] leading-relaxed text-slate-500">{historySearch ? "No conversations match that search." : "Your conversations will appear here."}</p>
                  )}
                </div>
                <div className="border-t border-white/10 p-4 text-[10px] leading-relaxed text-slate-500">
                  Conversations and saved context are private to your account within this workspace.
                </div>
              </aside>

              <main className="flex min-h-0 min-w-0 flex-col bg-[#111c2d]">
                <div className="flex h-[54px] shrink-0 items-center justify-between border-b border-white/[0.07] px-4 sm:px-7">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-slate-200">
                      {conversations.find((item) => item.id === activeConversationId)?.title || "New conversation"}
                    </p>
                    <p className="text-[10px] text-slate-500">Conversation memory is on</p>
                  </div>
                  <button type="button" onClick={startNewConversation} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] text-slate-300 transition hover:bg-white/[0.05] hover:text-white lg:hidden">
                    <CirclePlus className="h-3.5 w-3.5"/> New
                  </button>
                </div>

                <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-7 sm:px-7 lg:px-10">
                  <div className="mx-auto w-full max-w-[900px]">
                    {isLoadingHistory && (
                      <div className="flex items-center gap-3 py-8 text-[13px] text-slate-400">
                        <LoaderCircle className="h-4 w-4 animate-spin text-violet-300"/> Restoring your conversation…
                      </div>
                    )}
                    {historyError && (
                      <div className="mb-5 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] px-4 py-3 text-[12px] text-rose-200">{historyError}</div>
                    )}
                    {!messages.length && !isLoadingHistory && (
                      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-[720px] py-8 sm:py-16">
                        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-300/25 bg-violet-300/10 text-violet-200">
                          <Sparkles className="h-6 w-6"/>
                        </div>
                        <h3 className="text-[27px] font-semibold tracking-tight text-white sm:text-[34px]">What are we investigating?</h3>
                        <p className="mt-3 max-w-[620px] text-[14px] leading-7 text-slate-400">Ask about competitors, markets, financial performance, hiring, technology or emerging risks. RivalMap will keep the thread and show the evidence behind its answers.</p>
                        <div className="mt-8 grid gap-3 sm:grid-cols-3">
                          {STARTER_PROMPTS.map((prompt) => (
                            <button key={prompt} type="button" onClick={() => { setQuestion(prompt); composerRef.current?.focus(); }} className="rounded-xl border border-white/10 bg-white/[0.035] p-4 text-left text-[12px] leading-5 text-slate-300 transition hover:border-violet-300/30 hover:bg-white/[0.06] hover:text-white">
                              {prompt}
                              <ChevronRight className="mt-3 h-4 w-4 text-violet-300"/>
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
                                <div className="max-w-[88%] rounded-2xl rounded-br-md border border-slate-500/20 bg-[#263852] px-4 py-3.5 sm:max-w-[78%] sm:px-5">
                                  <MarkdownAnswer content={message.content}/>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start gap-3 sm:gap-4">
                                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-300/10 text-violet-200">
                                  <BrainCircuit className="h-[18px] w-[18px]"/>
                                </span>
                                <div className="min-w-0 flex-1 pt-0.5">
                                  <div className="mb-3 flex flex-wrap items-center gap-2">
                                    <span className="text-[13px] font-semibold text-white">RivalMap AI</span>
                                    {message.answerMode && (
                                      <span className={`rounded-full border px-2 py-0.5 text-[10px] ${message.answerMode === "evidence" ? "border-emerald-300/20 bg-emerald-300/[0.06] text-emerald-200" : message.answerMode === "mixed" ? "border-amber-300/20 bg-amber-300/[0.06] text-amber-200" : "border-slate-400/20 bg-white/[0.04] text-slate-400"}`}>
                                        {message.answerMode === "evidence" ? "Evidence-backed" : message.answerMode === "mixed" ? "Evidence + context" : "General response"}
                                      </span>
                                    )}
                                  </div>
                                  <MarkdownAnswer content={message.content}/>
                                  {message.citations.length > 0 && (
                                    <div className="mt-5 border-t border-white/[0.08] pt-4">
                                      <div className="mb-3 flex items-center justify-between gap-3">
                                        <p className="text-[11px] font-semibold text-slate-300">Sources used</p>
                                        <span className="text-[10px] text-slate-500">{message.citations.length} linked records</span>
                                      </div>
                                      <div className="grid gap-2 sm:grid-cols-2">
                                        {message.citations.map((citation) => (
                                          <EvidenceCard key={citation.citation + "-" + (citation.source_record_id || citation.source_table || "record")} citation={citation} onOpen={selectEvidence}/>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  {message.followups?.length ? (
                                    <div className="mt-5">
                                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Continue investigating</p>
                                      <div className="flex flex-wrap gap-2">
                                        {message.followups.map((followup) => (
                                          <button key={followup} type="button" disabled={isSending} onClick={() => { setQuestion(followup); composerRef.current?.focus(); }} className="rounded-full border border-violet-300/20 bg-violet-300/[0.06] px-3 py-2 text-[11px] text-violet-100 transition hover:border-violet-200/50 hover:bg-violet-300/10 disabled:opacity-50">{followup}</button>
                                        ))}
                                      </div>
                                    </div>
                                  ) : null}
                                  <div className="mt-3 flex items-center gap-1 opacity-70 transition group-hover:opacity-100">
                                    <button type="button" onClick={() => void copyMessage(message)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200">
                                      {copiedMessageId === message.id ? <Check className="h-3.5 w-3.5"/> : <Copy className="h-3.5 w-3.5"/>}
                                      {copiedMessageId === message.id ? "Copied" : "Copy"}
                                    </button>
                                    {message.createdAt && <span className="text-[10px] text-slate-600">{formatRelativeDate(message.createdAt)}</span>}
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
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-300/10 text-violet-200"><BrainCircuit className="h-4 w-4"/></span>
                        <div className="rounded-xl border border-white/10 bg-white/[0.035] px-4 py-3">
                          <div className="flex items-center gap-2 text-[12px] text-slate-300">
                            <span>Thinking through your question</span>
                            <span className="flex gap-1">
                              {[0, 1, 2].map((dot) => <motion.i key={dot} className="h-1.5 w-1.5 rounded-full bg-violet-300" animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.16 }}/>)}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 border-t border-white/10 bg-[#101a2a]/95 px-4 py-4 backdrop-blur sm:px-7">
                  <form onSubmit={submitQuestion} className="mx-auto max-w-[900px]">
                    <div className="rounded-2xl border border-white/15 bg-[#0b1422] p-2 shadow-[0_12px_40px_rgba(0,0,0,.18)] transition focus-within:border-violet-300/45 focus-within:ring-2 focus-within:ring-violet-300/10">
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
                        className="max-h-36 min-h-[54px] w-full resize-y bg-transparent px-3 py-2 text-[14px] leading-6 text-white outline-none placeholder:text-slate-500 disabled:opacity-60"
                      />
                      <div className="flex items-center justify-between gap-3 px-2 pb-1">
                        <p className="text-[10px] text-slate-500">Enter to send · Shift + Enter for a new line</p>
                        <button type="submit" disabled={!question.trim() || isSending} className="inline-flex h-9 items-center gap-2 rounded-xl bg-violet-300 px-4 text-[12px] font-semibold text-[#17122d] transition hover:bg-violet-200 disabled:cursor-not-allowed disabled:opacity-35">
                          Send <Send className="h-3.5 w-3.5"/>
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </main>

              <aside className="hidden min-h-0 flex-col border-l border-white/10 bg-[#0e1726] xl:flex">
                <div className="border-b border-white/10 p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace context</p>
                  <p className="mt-2 text-[14px] font-semibold text-white">Current investigation</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-400">{contextSummary}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-white/[0.04] p-3">
                      <p className="text-[10px] text-slate-500">Competitors</p>
                      <p className="mt-1 text-[20px] font-semibold text-white">{competitorRows.length}</p>
                    </div>
                    <div className="rounded-lg bg-white/[0.04] p-3">
                      <p className="text-[10px] text-slate-500">Records in view</p>
                      <p className="mt-1 text-[20px] font-semibold text-white">{intelligence.length.toLocaleString()}</p>
                    </div>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Evidence in this thread</p>
                    <span className="text-[10px] text-violet-200">{latestEvidence.length}</span>
                  </div>
                  {latestEvidence.length ? (
                    <div className="space-y-2">
                      {latestEvidence.map((citation) => (
                        <EvidenceCard key={citation.citation + "-side"} citation={citation} onOpen={selectEvidence}/>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-white/10 p-4 text-[11px] leading-relaxed text-slate-500">
                      Sources will appear here after RivalMap retrieves supporting records.
                    </div>
                  )}
                </div>
                <div className="border-t border-white/10 p-4 text-[10px] leading-relaxed text-slate-500">
                  <div className="flex items-center gap-2 text-slate-300"><FileSearch className="h-3.5 w-3.5 text-violet-300"/> Evidence stays attached to its answer</div>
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
