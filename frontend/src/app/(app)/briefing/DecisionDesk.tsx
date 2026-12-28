"use client";
import { useEffect, useState } from "react";
import {
  FileText,
  ListChecks,
  Compass,
  GitBranch,
  Presentation,
  Download,
  Printer,
} from "lucide-react";
import { assist, type Creativity } from "@/lib/ai/decisions";
import { useOrgContext } from "@/lib/context/OrgContext";
import css from "./Morning.module.css";

type Item = {
  title: string;
  url: string;
  detail?: string;
  action?: string;
  due?: string;
};
type Output = {
  title: string;
  body: string;
  temperature: number;
  model: string;
};
type Document = Output & { id: string; created: string; sources: Item[] };
const tasks = [
  ["report", "Prepare report", FileText],
  ["actions", "Prepare actionables", ListChecks],
  ["strategy", "Develop strategies", Compass],
  ["scenarios", "Explore scenarios", GitBranch],
  ["brief", "Prepare board brief", Presentation],
] as const;

function exportText(doc: Document) {
  return [
    "# " + doc.title,
    "RivalMap · " +
      doc.created +
      " · " +
      doc.model +
      " · Temperature " +
      doc.temperature,
    doc.body,
    "## Sources",
    ...doc.sources.map(
      (s, i) =>
        "[" +
        (i + 1) +
        "] " +
        s.title +
        " — " +
        new URL(s.url, location.origin).href,
    ),
  ].join("\n\n");
}
function download(doc: Document) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([exportText(doc)], { type: "text/plain;charset=utf-8" }),
  );
  a.download =
    "RivalMap-" +
    doc.title.replaceAll(" ", "-") +
    "-" +
    doc.created.slice(0, 10) +
    ".md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function printDoc(doc: Document) {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.opener = null;
  win.document.title = "RivalMap · " + doc.title;
  const main = win.document.createElement("main");
  main.style.cssText =
    "margin:40px auto;max-width:720px;font:16px/1.6 system-ui;color:#12243e;overflow-wrap:anywhere";
  exportText(doc)
    .split("\n")
    .forEach((line) => {
      const el = win.document.createElement(
        line.startsWith("# ") ? "h1" : line.startsWith("#") ? "h2" : "p",
      );
      el.textContent = line.replace(/^#+\s*/, "").replaceAll("**", "");
      main.appendChild(el);
    });
  win.document.body.appendChild(main);
  win.print();
  return true;
}
export default function DecisionDesk({
  items,
  storageKey,
}: {
  items: Item[];
  storageKey: string;
}) {
  const { organizationId } = useOrgContext();
  const [selected, setSelected] = useState<string[]>([]);
  const [level, setLevel] = useState<Creativity>("balanced");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [docs, setDocs] = useState<Document[]>([]);
  const [active, setActive] = useState<Document>();
  const key = storageKey + ":documents:v1";
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(list)) setDocs(list);
    } catch {
      setError("Could not load saved documents on this device.");
    }
  }, [key]);
  const chosen = items.filter((item) => selected.includes(item.url));
  const sources = chosen.length ? chosen : items;
  async function generate(task: string) {
    if (
      !organizationId ||
      !storageKey ||
      busy ||
      !sources.length ||
      sources.length > 20
    )
      return;
    setBusy(task);
    setError("");
    try {
      const output = await assist<Output>(
        organizationId,
        task,
        sources.map((s) => ({
          title: s.title,
          detail: [
            s.detail,
            s.action && "Personal action: " + s.action,
            s.due && "Due: " + s.due,
          ]
            .filter(Boolean)
            .join("\n"),
        })),
        level,
      );
      if (!output.body?.trim())
        throw new Error("OpenAI returned an empty document. Please retry.");
      const doc = {
        ...output,
        id: crypto.randomUUID(),
        created: new Date().toISOString(),
        sources: sources.map(({ title, url }) => ({ title, url })),
      };
      setActive(doc);
      try {
        const next = [doc, ...JSON.parse(localStorage.getItem(key) || "[]")];
        localStorage.setItem(key, JSON.stringify(next));
        setDocs(next);
      } catch {
        setError(
          "Storage is full or unavailable. Download this document before leaving.",
        );
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Generation failed. Please retry.",
      );
    } finally {
      setBusy("");
    }
  }
  if (!storageKey || !organizationId) return null;
  return (
    <div className={css.desk}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3>AI workspace</h3>
        <label className="text-sm font-semibold">
          Creativity{" "}
          <select
            className="rounded-lg border border-slate-200 bg-white p-2"
            disabled={!!busy}
            value={level}
            onChange={(e) => setLevel(e.target.value as Creativity)}
          >
            <option value="focused">Focused</option>
            <option value="balanced">Balanced</option>
            <option value="exploratory">Exploratory</option>
          </select>
        </label>
      </div>
      {items.length > 0 && (
        <>
          <details className="my-3 text-sm">
            <summary className="cursor-pointer font-bold text-blue-700">
              {chosen.length ? "Selected" : "All saved items"} ·{" "}
              {sources.length} — Choose sources
            </summary>
            <div className="my-2 max-h-52 space-y-2 overflow-y-auto">
              {items.map((s) => (
                <label key={s.url} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    disabled={!!busy}
                    checked={selected.includes(s.url)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, s.url]
                          : selected.filter((u) => u !== s.url),
                      )
                    }
                  />
                  {s.title}
                </label>
              ))}
            </div>
          </details>
          <p className="text-sm">
            OpenAI uses saved titles, available summaries and your action notes.
            Exploratory mode gives suggestions more room for unconventional
            ideas.
          </p>
          {sources.length > 20 && (
            <p role="alert">Select up to 20 items to continue.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {tasks.map(([task, label, Icon]) => (
              <button
                key={task}
                disabled={!!busy || sources.length > 20}
                onClick={() => generate(task)}
              >
                <Icon size={16} />
                {busy === task ? "Preparing…" : label}
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {docs.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer font-bold">
            Saved documents ({docs.length})
          </summary>
          <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
            {docs.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 py-2"
              >
                <button onClick={() => setActive(d)}>
                  {d.title} · {new Date(d.created).toLocaleString()}
                </button>
                <button onClick={() => download(d)}>
                  <Download size={15} /> Download
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      {active && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3>{active.title}</h3>
            <button onClick={() => setActive(undefined)}>Close document</button>
          </div>
          <p className="text-sm">
            {new Date(active.created).toLocaleString()} · {active.model} ·
            Temperature {active.temperature}
          </p>
          <div className="mb-4 flex flex-wrap gap-2">
            <button onClick={() => download(active)}>
              <Download size={16} />
              Download Markdown
            </button>
            <button
              onClick={() => {
                if (!printDoc(active))
                  setError("Allow popups to print or save a PDF.");
              }}
            >
              <Printer size={16} />
              Print / Save PDF
            </button>
          </div>
          {active.body.split("\n").map((line, i) =>
            line.startsWith("#") ? (
              <h4 className="mt-4 font-bold text-blue-900" key={i}>
                {line.replace(/^#+\s*/, "")}
              </h4>
            ) : (
              <p key={i}>{line.replaceAll("**", "")}</p>
            ),
          )}
          <h4 className="mt-4 font-bold">Sources</h4>
          {active.sources.map((s, i) => (
            <div key={s.url}>
              <a target="_blank" href={s.url} rel="noopener noreferrer">
                [{i + 1}] {s.title}
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
