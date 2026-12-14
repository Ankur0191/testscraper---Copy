"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useOrgContext } from "@/lib/context/OrgContext";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import type { CompetitorRow } from "@/lib/supabase/types";
import Link from "next/link";
import { Pin, ArrowUpRight, PinOff } from "lucide-react";

type Company = Pick<
  CompetitorRow,
  | "id"
  | "slug"
  | "name"
  | "employees"
  | "growth"
  | "revenue"
  | "key_markets"
  | "core_business"
  | "is_primary"
  | "updated_at"
>;
function useResearchData() {
  const { organizationId, userId } = useOrgContext();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pinError, setPinError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!organizationId || !userId || !SUPABASE_CONFIGURED)
          throw new Error();
        const client = createClient();
        const [rows, saved] = await Promise.all([
          client
            .from("competitors")
            .select(
              "id,slug,name,employees,growth,revenue,key_markets,core_business,is_primary,updated_at",
            )
            .eq("organization_id", organizationId)
            .eq("is_tracked", true)
            .order("name"),
          client
            .from("competitor_pins")
            .select("competitor_id")
            .eq("organization_id", organizationId)
            .eq("user_id", userId)
            .order("created_at"),
        ]);
        if (!active) return;
        if (rows.error) throw rows.error;
        setCompanies(rows.data);
        if (saved.error)
          setPinError(
            "Pinning is unavailable. Check the personal pins migration and workspace access.",
          );
        else setPins(saved.data.map((row) => row.competitor_id));
      } catch {
        if (active)
          setError(
            "Unable to load tracked companies. Check workspace access and reload.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [organizationId, userId]);
  async function toggle(id: string) {
    if (!organizationId || !userId || busy) return;
    const values = {
      organization_id: organizationId,
      user_id: userId,
      competitor_id: id,
    };
    const table = createClient().from("competitor_pins");
    const remove = pins.includes(id);
    setBusy(true);
    try {
      const { error } = await (remove
        ? table.delete().match(values)
        : table.upsert(values, { ignoreDuplicates: true }));
      if (error) throw error;
      setPins(remove ? pins.filter((x) => x !== id) : [...pins, id]);
      setPinError("");
    } catch {
      setPinError(
        "Could not save your pin. Check workspace access and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return { companies, pins, busy, loading, error, pinError, toggle };
}
const Context = createContext<ReturnType<typeof useResearchData> | null>(null);
export function ResearchProvider({ children }: { children: ReactNode }) {
  const data = useResearchData();
  return <Context.Provider value={data}>{children}</Context.Provider>;
}
export function useResearch() {
  const data = useContext(Context);
  if (!data) throw Error("Missing ResearchProvider");
  return data;
}
const metrics = [
  ["Reported revenue", (c: Company) => c.revenue],
  ["Employees", (c: Company) => c.employees],
  ["Reported growth", (c: Company) => c.growth],
  ["Core business", (c: Company) => c.core_business?.join(" · ")],
  ["Key markets", (c: Company) => c.key_markets?.join(" · ")],
  [
    "Profile updated",
    (c: Company) => new Date(c.updated_at).toLocaleDateString(),
  ],
] as const;
export default function Research({ compare = false }: { compare?: boolean }) {
  const { companies, pins, busy, loading, error, pinError, toggle } =
    useResearch();
  const [selected, setSelected] = useState<string[] | null>(null);
  const [query, setQuery] = useState("");
  const ids =
    selected ??
    [...new Set([...pins, ...companies.map((c) => c.id)])]
      .filter((id) => companies.some((c) => c.id === id))
      .slice(0, 2);
  const columns = companies.filter((c) => ids.includes(c.id));
  const visible = companies
    .filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)));
  return (
    <section className="mx-auto max-w-6xl p-5 md:p-10 text-[var(--text-primary)]">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <Link href="/competitors" className="text-sm text-[var(--accent)]">
            Competitors
          </Link>
          <h1 className="text-3xl font-bold tracking-tight mt-2">
            {compare ? "Compare companies" : "Pinned companies"}
          </h1>
        </div>
        <Link
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-white text-sm"
          href={compare ? "/pinned" : "/compare"}
        >
          {compare ? "Manage pins" : "Compare companies"} →
        </Link>
      </div>
      <p className="mt-3 mb-6 text-sm text-[var(--text-secondary)]">
        {compare
          ? "Select two to four companies. Revenue is shown as reported, without currency conversion."
          : "Pin companies for direct access from the sidebar. Your pins are private."}
      </p>
      {loading
        ? "Loading companies…"
        : error ||
          (!companies.length ? (
            <Link href="/onboarding/competitor/new">
              Add your first competitor →
            </Link>
          ) : compare ? (
            <>
              <div className="flex flex-wrap gap-2 mb-6">
                {companies.map((c) => {
                  const active = ids.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      aria-pressed={active}
                      disabled={!active && ids.length >= 4}
                      onClick={() =>
                        setSelected(
                          active
                            ? ids.filter((id) => id !== c.id)
                            : [...ids, c.id],
                        )
                      }
                      className="rounded-full border border-[var(--sidebar-border)] text-sm px-4 py-2 aria-pressed:bg-[var(--sidebar-active-bg)] aria-pressed:text-[var(--sidebar-active-fg)] disabled:opacity-40"
                    >
                      {active ? "✓ " : "+ "}
                      {c.name}
                    </button>
                  );
                })}
              </div>
              {columns.length < 2 ? (
                "Select at least two companies."
              ) : (
                <div className="overflow-auto rounded-2xl border border-[var(--sidebar-border)] bg-[var(--sidebar)]">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th className="p-5">Company</th>
                        {columns.map((c) => (
                          <th className="min-w-48 p-5" key={c.id}>
                            <Link
                              className="text-[var(--accent)]"
                              href={"/competitors/" + c.slug}
                            >
                              {c.name} ↗
                            </Link>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.map(([label, get]) => (
                        <tr
                          key={label}
                          className="border-t border-[var(--sidebar-border)] align-top"
                        >
                          <th scope="row" className="p-5 min-w-40">
                            {label}
                          </th>
                          {columns.map((c) => (
                            <td className="p-5" key={c.id}>
                              {get(c) || "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              {pinError && <p role="alert">{pinError}</p>}
              <input
                type="search"
                aria-label="Search companies"
                placeholder="Search companies"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="p-3 my-4 border border-[var(--sidebar-border)] bg-[var(--sidebar)] rounded-xl w-full"
              />
              {!visible.length && "No matching companies."}
              {visible.map((c) => {
                const pinned = pins.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 border-b border-[var(--sidebar-border)] py-4"
                  >
                    <Link
                      className="font-semibold hover:underline"
                      href={"/competitors/" + c.slug}
                    >
                      {c.name} <ArrowUpRight className="inline" size={15} />
                      {c.is_primary && <small> Your company</small>}
                    </Link>
                    <button
                      aria-pressed={pinned}
                      disabled={busy}
                      onClick={() => toggle(c.id)}
                      className="flex gap-2 items-center rounded-xl px-4 py-2 text-sm aria-pressed:bg-[var(--sidebar-active-bg)] text-[var(--accent)]"
                    >
                      {pinned ? <PinOff size={16} /> : <Pin size={16} />}
                      {pinned ? "Unpin" : "Pin"}
                    </button>
                  </div>
                );
              })}
            </>
          ))}
    </section>
  );
}
