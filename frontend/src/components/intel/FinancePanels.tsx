"use client";

import { useOrgContext } from "@/lib/context/OrgContext";
import { useAssessments, type Assessment } from "@/lib/ai/decisions";
import {
  createContext,
  useContext,
  type ReactNode,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useFinancialCurrency } from "@/lib/financial-currency/FinancialCurrencyContext";
import type {
  PillarRecord as Row,
  PillarCompetitor,
} from "@/lib/intelligence/pillarWorkspace";
import {
  metricName,
  period,
  group,
  peerEvidence,
} from "@/lib/intelligence/ratioRating";

export const control =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:border-blue-400 focus-visible:outline-blue-600";
export const panel = "rounded-2xl border border-slate-200 bg-white shadow-sm";
export const primary =
  "rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800";
type Format = (row: Row) => string;
const number = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
function pct(v: number | null) {
  return v == null ? "—" : v.toFixed(1) + "%";
}
function Growth({ v }: { v: number | null }) {
  return (
    <span
      className={
        "inline-block rounded-md px-2 py-1 font-bold " +
        (!v
          ? ""
          : v > 0
            ? "bg-emerald-100 text-emerald-900"
            : "bg-red-100 text-red-900")
      }
    >
      {v && v > 0 ? "+" : ""}
      {pct(v)}
    </span>
  );
}
const Ratings = createContext<Record<string, Assessment>>({});
export function AiRatings({
  rows,
  all,
  children,
}: {
  rows: Row[];
  all: Row[];
  children: ReactNode;
}) {
  const inputs = rows.flatMap((r) => {
    if (
      r.sourceTable !== "financial_facts" ||
      !["multiple", "percent"].includes(String(r.attributes.unit)) ||
      r.attributes.value == null
    )
      return [];
    const peers = peerEvidence(r, all);
    const unit = r.attributes.unit === "percent" ? "%" : "×";
    return [
      {
        id: r.id,
        title: r.companyName + " · " + metricName(r),
        detail:
          period(r) +
          " · " +
          r.attributes.value +
          unit +
          (peers
            ? " · Median " +
              peers.median.toFixed(2) +
              unit +
              " across " +
              peers.count +
              " other companies"
            : " · No reliable peer benchmark"),
      },
    ];
  });
  const result = useAssessments("ratios", inputs);
  return (
    <Ratings.Provider value={result.labels}>
      {result.error ? (
        <div className="mb-3 text-sm text-amber-800">
          {result.error}{" "}
          <button className={control} onClick={result.retry}>
            Retry AI ratings
          </button>
        </div>
      ) : result.loading ? (
        <p className="mb-3 text-sm text-blue-700" role="status">
          OpenAI is reviewing financial ratios…
        </p>
      ) : null}
      {children}
    </Ratings.Provider>
  );
}
export function Ratio({
  row,
  all,
  format,
  large = false,
}: {
  large?: boolean;
  row: Row;
  all: Row[];
  format: Format;
}) {
  const rating = peerEvidence(row, all);
  const assessment = useContext(Ratings)[row.id];
  const score =
    assessment?.label === "Favorable"
      ? 1
      : assessment?.label === "Unfavorable"
        ? -1
        : 0;
  const note = rating
    ? "Median " +
      rating.median.toFixed(2) +
      (row.attributes.unit === "percent" ? "%" : "×") +
      " across " +
      rating.count +
      " peers"
    : "";
  return (
    <span
      title={[assessment?.reason, note].filter(Boolean).join(" · ")}
      tabIndex={assessment ? 0 : undefined}
      className={
        "inline-block rounded-md py-1 font-extrabold tabular-nums " +
        (large
          ? "max-w-full break-words text-xl xl:text-2xl "
          : "whitespace-nowrap text-sm ") +
        (large && !score ? "" : "px-2 ") +
        (score > 0
          ? "bg-emerald-100 text-emerald-900"
          : score < 0
            ? "bg-red-100 text-red-900"
            : "text-slate-900")
      }
    >
      {score > 0 ? "✓ " : score < 0 ? "! " : ""}
      {format(row)}
      <span className="sr-only">
        {score > 0 ? " Favorable " : score < 0 ? " Unfavorable " : " "}
        {assessment?.reason} {note}
      </span>
    </span>
  );
}
export function Metrics({
  rows,
  all,
  format,
  custom,
}: {
  rows: Row[];
  all: Row[];
  format: Format;
  custom: boolean;
}) {
  const [search, setSearch] = useState("");
  const filtered = rows.filter((r) =>
    metricName(r).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-3xl text-sm leading-relaxed text-slate-600">
          <strong className="text-emerald-800">✓ Favorable</strong> ·{" "}
          <strong className="text-red-800">! Unfavorable</strong> · OpenAI
          assessment
          <details>
            <summary className="cursor-pointer font-bold text-blue-700">
              Why this rating?
            </summary>
            OpenAI evaluates each ratio using the metric, reporting period and
            available peer median. Hover over a value for its explanation.
            Unrated and neutral values have no color. AI assessments may be
            wrong.
          </details>
        </div>
        <input
          type="search"
          aria-label="Search metrics"
          className={control + " w-full sm:w-56"}
          placeholder="Search metrics"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {!filtered.length && <p>No matching metrics.</p>}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {(custom
          ? ["Saved order"]
          : ["Operating results", "Returns & debt", "Market valuation"]
        ).map((title) => {
          const items = filtered.filter((r) => custom || group(r) === title);
          if (!items.length) return null;
          const same = items.every((r) => period(r) === period(items[0]));
          return (
            <div
              key={title}
              className={
                "rounded-xl border border-slate-200 " +
                (custom ? "lg:col-span-3" : "")
              }
            >
              <h3 className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-4 text-base font-extrabold">
                {title}
                {same && (
                  <span className="text-xs text-slate-500">
                    {period(items[0])}
                  </span>
                )}
              </h3>
              <div className={custom ? "grid lg:grid-cols-3" : ""}>
                {items.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 px-3 py-2 text-sm text-slate-700 last:border-0"
                  >
                    <div className="min-w-0 flex-1 basis-36 break-words">
                      {metricName(r)}
                      {!same && (
                        <div className="text-xs text-slate-500">
                          {period(r)}
                        </div>
                      )}
                      {r.status && (
                        <div className="text-xs text-slate-600">{r.status}</div>
                      )}
                    </div>
                    <Ratio row={r} format={format} all={all} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
const featured = [
  /^revenue growth$/i,
  /^organic (revenue )?growth$/i,
  /^operating margin$/i,
  /^free cash flow$/i,
  /^market cap(italization)?$/i,
];
function latest(rows: Row[], pattern: RegExp) {
  return rows
    .filter(
      (r) => pattern.test(metricName(r)) && number(r.attributes.value) != null,
    )
    .sort(
      (a, b) =>
        Number(b.attributes.fiscalYear) - Number(a.attributes.fiscalYear),
    )[0];
}
export function Summary({
  all,
  facts,
  segments,
  format,
  onTab,
}: {
  all: Row[];
  facts: Row[];
  segments: Row[];
  format: Format;
  onTab: (id: string) => void;
}) {
  const picks = [
    ...new Set(
      [...featured.map((p) => latest(facts, p)), ...facts].filter(Boolean),
    ),
  ].slice(0, 5);
  const growing = segments
    .filter((r) => number(r.attributes.growth) != null)
    .sort(
      (a, b) =>
        Number(b.attributes.fiscalYear) - Number(a.attributes.fiscalYear),
    );
  const cohort = growing
    .filter((r) => period(r) === period(growing[0]))
    .sort((a, b) => Number(b.attributes.growth) - Number(a.attributes.growth));
  const first = cohort[0],
    last = cohort.at(-1);
  return (
    <>
      {picks.length > 0 && (
        <div
          className={
            panel +
            " grid grid-cols-2 divide-slate-200 md:grid-cols-3 xl:grid-cols-5 xl:divide-x"
          }
        >
          {picks.map((r) => (
            <div key={r.id} className="min-w-0 p-3 sm:p-5">
              <div className="text-sm font-semibold text-slate-600">
                {metricName(r)}
              </div>
              <div className="my-2">
                <Ratio large row={r} all={all} format={format} />
              </div>
              <div className="text-xs text-slate-500">{period(r)}</div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50 p-6">
        <div className="min-w-0 flex-1 basis-96">
          <h2 className="mb-3 flex items-center gap-2 font-extrabold text-blue-700">
            <Sparkles size={19} /> Executive briefing
          </h2>
          {first &&
          last &&
          first !== last &&
          first.attributes.growth !== last.attributes.growth ? (
            <>
              <p className="text-xl font-extrabold">
                {first.title} had the highest growth at{" "}
                {pct(number(first.attributes.growth))}.
              </p>
              <p className="mt-2 text-slate-700">
                {last.title} had the lowest at{" "}
                {pct(number(last.attributes.growth))} across {cohort.length}{" "}
                segments · {period(first)}
              </p>
            </>
          ) : (
            <p>
              {facts.length} numeric metrics and {segments.length} segment
              records in this view.
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <button onClick={() => onTab("analysis")} className={primary}>
            Open AI analysis
          </button>
          <FinanceAction row={facts[0] ?? segments[0]} />
        </div>
      </div>
    </>
  );
}
export function Segments({ rows }: { rows: Row[] }) {
  const { convertAmount, formatMoney, currency } = useFinancialCurrency();
  const [sort, setSort] = useState("revenue");
  const items = rows.map((r) => {
    const a = r.attributes,
      value = number(a.segmentRevenue),
      code = String(a.revenueCurrency || "");
    return {
      r,
      revenue: value == null ? null : convertAmount(value, code),
      display:
        value == null ? "—" : formatMoney(value, code, { compact: true }),
      growth: number(a.growth),
      margin: number(a.margin),
    };
  });
  const key = sort as "revenue" | "growth" | "margin";
  items.sort((a, b) => (b[key] ?? -Infinity) - (a[key] ?? -Infinity));
  const max = Math.max(1, ...items.map((i) => i.revenue ?? 0)),
    limit = Math.max(1, ...items.map((i) => Math.abs(i.growth ?? 0)));
  return (
    <section className={panel + " overflow-hidden"}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="text-xl font-extrabold">
          Segment performance{" "}
          <span className="text-sm font-normal text-slate-500">
            · {currency}
          </span>
        </h2>
        <select
          aria-label="Sort segments"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className={control}
        >
          {["revenue", "growth", "margin"].map((k) => (
            <option key={k} value={k}>
              Sort by {k}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-right text-sm tabular-nums">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="p-4 text-left">Business segment</th>
              <th className="w-[32%] px-4">Revenue</th>
              <th className="w-[28%] px-4">Growth</th>
              <th className="px-5">Margin</th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ r, revenue, display, growth, margin }) => (
              <tr key={r.id} className="border-t border-slate-100 font-bold">
                <th className="px-5 py-3 text-left">
                  {r.title}
                  <div className="text-xs font-normal text-slate-500">
                    {period(r)}
                    {r.status === "warning" ? " · Review required" : ""}
                  </div>
                </th>
                <td className="px-4">
                  <div className="flex items-center gap-4">
                    <div className="h-2.5 flex-1 rounded bg-slate-100">
                      <div
                        className="h-full rounded bg-blue-500"
                        style={{
                          width: (Math.max(0, revenue ?? 0) / max) * 100 + "%",
                        }}
                      />
                    </div>
                    {display}
                  </div>
                </td>
                <td className="px-4">
                  <div className="flex items-center gap-3">
                    <div className="relative h-2 flex-1">
                      <div className="absolute -top-1 left-1/2 h-4 border-l border-slate-400" />
                      <div
                        className={
                          "absolute h-full rounded " +
                          ((growth ?? 0) < 0
                            ? "right-1/2 bg-red-500"
                            : "left-1/2 bg-emerald-500")
                        }
                        style={{
                          width: (Math.abs(growth ?? 0) / limit) * 50 + "%",
                        }}
                      />
                    </div>
                    <div className="w-20">
                      <Growth v={growth} />
                    </div>
                  </div>
                </td>
                <td className="px-5">{pct(margin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Compare({
  companies,
  all,
  select,
}: {
  companies: PillarCompetitor[];
  all: Row[];
  select: (id: string) => void;
}) {
  const { formatMoney } = useFinancialCurrency();
  const [query, setQuery] = useState("");
  const visible = companies.filter((c) =>
    c.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <AiRatings
      all={all}
      rows={companies.flatMap((c) => {
        const facts = all.filter(
          (r) =>
            r.sourceTable === "financial_facts" &&
            r.companySlug === c.slug &&
            r.attributes.periodType === "annual",
        );
        return featured
          .slice(0, 3)
          .map((pattern) => latest(facts, pattern))
          .filter(Boolean);
      })}
    >
      <section className={panel + " overflow-hidden"}>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-xl font-extrabold">Peer comparison</h2>
          <input
            className={control}
            aria-label="Search companies"
            type="search"
            placeholder="Search companies"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[810px] text-right text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {[
                  "Company",
                  "Revenue",
                  "Revenue growth",
                  "Organic growth",
                  "Operating margin",
                  "Free cash flow",
                  "Profile",
                ].map((s) => (
                  <th className="p-4 first:text-left" key={s}>
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const rows = all.filter(
                  (r) =>
                    r.sourceTable === "financial_facts" &&
                    r.companySlug === c.slug &&
                    r.attributes.periodType === "annual",
                );
                return (
                  <tr className="border-t border-slate-100" key={c.id}>
                    <td className="p-4 text-left">
                      <button
                        className="font-bold text-blue-700"
                        onClick={() => select(c.id)}
                      >
                        {c.name}
                      </button>
                    </td>
                    {[/^revenue$/i, ...featured.slice(0, 4)].map((pattern) => {
                      const row = latest(rows, pattern);
                      return (
                        <td className="p-3" key={pattern.source}>
                          {row ? (
                            <>
                              <Ratio
                                row={row}
                                all={all}
                                format={(r) =>
                                  r.attributes.unit === "currency"
                                    ? formatMoney(
                                        Number(r.attributes.value),
                                        String(
                                          r.attributes.originalCurrency || "",
                                        ),
                                        { compact: true },
                                      )
                                    : pct(number(r.attributes.value))
                                }
                              />
                              <div className="text-xs text-slate-500">
                                {period(row)}
                              </div>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      );
                    })}
                    <td className="p-4">
                      <Link
                        className="font-bold text-blue-700"
                        href={"/financials/" + encodeURIComponent(c.slug)}
                      >
                        Details
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="p-5 text-sm text-slate-600">
          {visible.length} companies · Latest annual figures per metric. AI · ✓
          Favorable · ! Unfavorable
        </p>
      </section>
    </AiRatings>
  );
}
export function exportRows(rows: Row[]) {
  const cell = (v: unknown) => {
    const str = String(v ?? "");
    const safe =
      typeof v === "string" && /^\s*[=+@-]/.test(str) ? "'" + str : str;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const data = [
    [
      "Company",
      "Record",
      "Type",
      "Period",
      "Value",
      "Unit",
      "Currency",
      "Growth (%)",
      "Margin (%)",
      "Source",
    ],
    ...rows.map((r) => [
      r.companyName,
      r.title,
      r.recordType,
      period(r),
      r.attributes.value,
      r.attributes.unit,
      r.attributes.originalCurrency,
      r.attributes.growth,
      r.attributes.margin,
      r.sourceUrl,
    ]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data.map((line) => line.map(cell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  a.download = "RivalMap-financials.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Use the same per-user, per-workspace action list as Morning and /saved.
function FinanceAction({ row }: { row?: Row }) {
  const { organizationId, userId } = useOrgContext();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  if (!row?.companySlug || !organizationId || !userId) return null;
  const key = "morning:" + organizationId + ":" + userId;
  const url = "/financials/" + encodeURIComponent(row.companySlug);
  const title = row.companyName + " · Financial review";
  return (
    <>
      <button
        className={control}
        onClick={() => {
          setMessage("");
          try {
            const saved = JSON.parse(localStorage.getItem(key) || "{}")[url];
            const form = dialog.current!.querySelector("form")!;
            form.querySelector("textarea")!.value = saved?.action || "";
            form.querySelector("input")!.value = saved?.due || "";
            dialog.current?.showModal();
          } catch {
            setMessage("Device storage unavailable.");
          }
        }}
      >
        + Create action
      </button>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      <dialog
        ref={dialog}
        className="m-auto w-[min(92vw,440px)] rounded-2xl p-6 backdrop:bg-slate-900/40"
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget),
              action = String(data.get("action")).trim();
            if (!action) {
              setMessage("Enter an action.");
              return;
            }
            try {
              const list = JSON.parse(localStorage.getItem(key) || "{}");
              list[url] = {
                ...list[url],
                title,
                url,
                action,
                due: data.get("due"),
              };
              localStorage.setItem(key, JSON.stringify(list));
              dialog.current?.close();
              setMessage("Saved on this device.");
            } catch {
              setMessage("Could not save on this device.");
            }
          }}
        >
          <h2 className="text-xl font-bold">{title}</h2>
          <label>
            Personal action
            <textarea
              required
              name="action"
              className={control + " mt-1 block w-full"}
            />
          </label>
          <label>
            Due date
            <input
              type="date"
              name="due"
              className={control + " mt-1 block w-full"}
            />
          </label>
          <p className="text-sm text-slate-600">
            Saves to Watchlist & actions on this device. Editing replaces your
            previous financial action for this company.
          </p>
          {message && <p role="status">{message}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={control}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button className={primary}>Save action</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
