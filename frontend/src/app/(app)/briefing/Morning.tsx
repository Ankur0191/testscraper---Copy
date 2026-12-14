"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, ArrowUpRight, Plus, Sunrise } from "lucide-react";
import { useOrgContext } from "@/lib/context/OrgContext";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import type { Snapshot } from "./page";
import "@fontsource/allura/400.css";
import css from "./Morning.module.css";

type Company = { id: string; name: string };
type Entry = {
  title: string;
  url: string;
  watching?: boolean;
  action?: string;
  due?: string;
};
type List = Record<string, Entry>;
type View = "welcome" | "stories" | "saved" | "closed";

function stories(snapshots: Snapshot[], companies: Company[]) {
  const seen = new Set<string>();
  const candidates = snapshots.flatMap((snapshot) => {
    const company = companies.find((c) => c.id === snapshot.competitor_id);
    if (!company || seen.has(company.id)) return [];
    seen.add(company.id);
    const week = snapshot.periods?.["7"];
    return (week?.cards ?? []).flatMap((card) => {
      const source = card.sources.find((s) =>
        /^https?:\/\//i.test(s.url || ""),
      );
      if (!source?.url || card.priority === "low") return [];
      return [
        {
          ...card,
          company: company.name,
          url: source.url,
          date: source.published_at,
          reviewed: week.morning_reviewed,
          batch: snapshot.generated_at,
        },
      ];
    });
  });
  const batch = snapshots.find(
    (s) => s.periods?.["7"]?.morning_reviewed,
  )?.generated_at;
  const used = new Set<string>();
  return candidates
    .filter((c) => !batch || (c.batch === batch && c.morning_rank))
    .sort(
      (a, b) =>
        (a.morning_rank ?? 9) - (b.morning_rank ?? 9) ||
        a.priority.localeCompare(b.priority) ||
        b.date.localeCompare(a.date),
    )
    .filter((c) => {
      const key = c.headline.trim().toLowerCase();
      if (used.has(key) || used.has(c.url)) return false;
      used.add(key);
      used.add(c.url);
      return true;
    })
    .slice(0, 4);
}

export default function Morning({
  companies,
  snapshots,
  ready,
}: {
  companies: Company[];
  snapshots: Snapshot[];
  ready: boolean;
}) {
  const { organizationId, userId } = useOrgContext();
  const key =
    userId && organizationId ? "morning:" + organizationId + ":" + userId : "";
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("closed");
  const [name, setName] = useState("");
  const [list, setList] = useState<List>({});
  const [edit, setEdit] = useState<Entry | null>(null);
  const [error, setError] = useState("");
  const [disabled, setDisabled] = useState(false);

  useEffect(() => {
    if (!key) return;
    const url = new URL(location.href);
    const login = url.searchParams.get("morning") === "1";
    const day = new Date().toDateString();
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      let show = login;
      try {
        const off = localStorage.getItem(key + ":off") === "1";
        setDisabled(off);
        setList(JSON.parse(localStorage.getItem(key) || "{}"));
        show = login && !off && localStorage.getItem(key + ":day") !== day;
        if (show) localStorage.setItem(key + ":day", day);
      } catch {
        setError("Device storage unavailable. Changes may not persist.");
      }
      if (login) {
        url.searchParams.delete("morning");
        history.replaceState(history.state, "", url);
      }
      if (show) setView("welcome");
    });
    if (login && SUPABASE_CONFIGURED) {
      void createClient()
        .from("profiles")
        .select("full_name")
        .eq("id", userId!)
        .maybeSingle()
        .then(({ data }) => {
          if (active) setName(data?.full_name?.trim().split(/\s+/)[0] || "");
        });
    }
    return () => {
      active = false;
    };
  }, [key, userId]);

  useEffect(() => {
    const el = dialog.current;
    if (view !== "closed") {
      el?.showModal();
      el?.scrollTo(0, 0);
    } else el?.close();
    if (view !== "welcome") return;
    const timer = setTimeout(() => setView("stories"), 2800);
    return () => clearTimeout(timer);
  }, [view]);

  function save(entry: Entry) {
    const next = { ...list, [entry.url]: entry };
    if (!entry.watching && !entry.action) delete next[entry.url];
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setList(next);
      setEdit(null);
      setError("");
    } catch {
      setError("Could not save on this device.");
    }
  }
  function close() {
    setEdit(null);
    setView("closed");
  }
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const cards = stories(snapshots, companies);
  const rows: (Entry & { story?: (typeof cards)[number] })[] =
    view === "saved"
      ? Object.values(list)
      : ready
        ? cards.map((story) => ({
            story,
            title: story.headline,
            url: story.url,
          }))
        : [];
  return (
    <>
      <button className={css.launch} onClick={() => setView("stories")}>
        <Sunrise size={15} /> Daily picks
      </button>
      <button className={css.launch} onClick={() => setView("saved")}>
        Watchlist & actions ({Object.keys(list).length})
      </button>
      <dialog
        ref={dialog}
        className={css.dialog}
        aria-label="Daily intelligence"
        onCancel={close}
      >
        <div className={css.shell}>
          <header>
            <strong>RivalMap</strong>
            <button onClick={close}>
              {view === "saved" ? "Back" : "Skip"} to briefing →
            </button>
          </header>
          {view === "welcome" ? (
            <section className={css.welcome}>
              <h2>
                {greeting === "Good morning" ? (
                  <svg
                    viewBox="0 0 540 148"
                    role="img"
                    aria-label="Good morning"
                  >
                    <defs>
                      <linearGradient id="pen" x2="0" y2="1">
                        <stop stopColor="#0028a6" />
                        <stop offset=".36" stopColor="#428aff" />
                        <stop offset=".6" stopColor="#13368e" />
                        <stop offset="1" stopColor="#416def" />
                      </linearGradient>
                    </defs>
                    <path
                      pathLength="1"
                      d="M82 54 C127 -6 42 10 16 75 C-6 133 74 88 83 65 Q51 144 26 134 C4 121 71 78 102 69 C78 85 107 107 116 74 C119 55 93 70 115 77 Q125 80 135 69 C111 86 141 108 149 72 C150 59 128 70 146 77 Q158 80 170 69 C141 80 158 115 180 72 L205 21 Q147 132 212 77 M226 91 Q246 44 236 81 L231 92 Q264 45 251 82 L247 92 Q286 44 269 83 Q263 104 299 69 C274 85 302 109 312 73 C312 57 290 71 308 77 Q320 80 333 64 L320 92 Q338 59 351 70 Q359 72 366 66 L354 92 Q392 43 377 84 Q372 106 412 66 Q381 121 430 68 L419 92 Q456 44 441 84 Q437 105 477 69 C448 86 469 108 490 68 Q458 153 440 134 C428 118 495 82 526 73 M416 51 l1 -2"
                    />
                  </svg>
                ) : (
                  <span>{greeting}</span>
                )}
                {name && <span>, {name}</span>}
              </h2>
              <p>Here’s what needs your attention.</p>
              <button
                className={css.primary}
                onClick={() => setView("stories")}
              >
                Review stories →
              </button>
            </section>
          ) : edit ? (
            <form
              key={edit.url}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const action = String(data.get("action")).trim();
                if (action)
                  save({ ...edit, action, due: String(data.get("due")) });
              }}
            >
              <h2>Personal action</h2>
              <p>{edit.title}</p>
              <label>
                Next step
                <input
                  name="action"
                  required
                  pattern=".*\S.*"
                  maxLength={300}
                  defaultValue={edit.action}
                  placeholder="What needs to happen?"
                />
              </label>
              <label>
                Due date
                <input type="date" name="due" defaultValue={edit.due} />
              </label>
              <button type="button" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button className={css.primary}>Save action</button>
            </form>
          ) : (
            view !== "closed" && (
              <section>
                <h2>
                  {view === "saved"
                    ? "Watchlist & actions"
                    : "What needs your attention"}
                </h2>
                <p>
                  {view === "saved"
                    ? "Saved on this device"
                    : "AI summaries · Latest available weekly briefing"}
                </p>
                {view === "stories" && !ready && (
                  <p role="status">Loading your briefing…</p>
                )}
                {view === "stories" && ready && !cards.length && (
                  <p>
                    No priority articles available. You can still explore the
                    full briefing.
                  </p>
                )}
                {view === "saved" && !Object.keys(list).length && (
                  <p>Watch a story or create an action to see it here.</p>
                )}
                <div className={css.grid}>
                  {rows.map((item) => {
                    const entry = list[item.url] || {
                      title: item.title,
                      url: item.url,
                    };
                    return (
                      <article key={item.url}>
                        {item.story && (
                          <>
                            <small>
                              {item.story.company} ·{" "}
                              {new Date(item.story.date).toLocaleDateString()}
                            </small>
                            <h3>{item.title}</h3>
                            <p>{item.story.description}</p>
                            <p>
                              <b>Why it matters </b>
                              {item.story.why_it_matters}
                            </p>
                          </>
                        )}
                        {!item.story && <h3>{item.title}</h3>}
                        {entry.action && (
                          <p>
                            {entry.action} {entry.due}{" "}
                            <button
                              onClick={() =>
                                save({ ...entry, action: "", due: "" })
                              }
                            >
                              Done ✓
                            </button>
                          </p>
                        )}
                        <footer>
                          <button
                            aria-pressed={!!entry.watching}
                            onClick={() =>
                              save({ ...entry, watching: !entry.watching })
                            }
                          >
                            <Bookmark size={16} />
                            {entry.watching ? "Watching" : "Watch"}
                          </button>
                          <button onClick={() => setEdit(entry)}>
                            <Plus size={16} />
                            {entry.action ? "Edit" : "Create"} action
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Read source <ArrowUpRight size={16} />
                          </a>
                        </footer>
                      </article>
                    );
                  })}
                </div>
                <aside>
                  <label>
                    <input
                      type="checkbox"
                      checked={disabled}
                      onChange={() => {
                        try {
                          localStorage.setItem(
                            key + ":off",
                            disabled ? "0" : "1",
                          );
                          setDisabled(!disabled);
                        } catch {
                          setError("Could not save preference.");
                        }
                      }}
                    />{" "}
                    Skip daily intro on this device
                  </label>
                  <button
                    onClick={() =>
                      setView(view === "saved" ? "stories" : "saved")
                    }
                  >
                    {view === "saved" ? "Daily picks" : "Watchlist & actions"}
                  </button>
                  <button className={css.primary} onClick={close}>
                    Continue to briefing →
                  </button>
                </aside>
              </section>
            )
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
