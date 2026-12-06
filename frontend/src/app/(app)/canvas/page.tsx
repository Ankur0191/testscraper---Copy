"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Building2,
  CircleDollarSign,
  Cpu,
  FileText,
  Loader2,
  MapPin,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { useOrgContext } from "@/lib/context/OrgContext";
import LeapStrategyPanel from "@/components/canvas/LeapStrategyPanel";
import CompanyLogo from "@/components/ui/CompanyLogo";

type Company = {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  logo_url: string | null;
  description: string | null;
  website: string | null;
  is_primary: boolean;
  external_id?: string | null;
};

type CoverageMetric = {
  label: string;
  value: number;
  icon: LucideIcon;
};

type CountResult = {
  count: number;
  error: string | null;
};

async function countRows(query: any): Promise<CountResult> {
  try {
    const result = await query;
    return {
      count: typeof result.count === "number" ? result.count : 0,
      error: result.error?.message ?? null,
    };
  } catch (error) {
    return {
      count: 0,
      error: error instanceof Error ? error.message : "Source query failed",
    };
  }
}

function companyWebsite(company: Company) {
  const direct = company.website?.trim();
  if (direct && /^https?:\/\//i.test(direct)) return direct;
  if (company.domain && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(company.domain)) {
    return "https://" + company.domain;
  }
  return null;
}

export default function LeapStrategyPage() {
  const { organizationId } = useOrgContext();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [primaryCompany, setPrimaryCompany] = useState<Company | null>(null);
  const [coverage, setCoverage] = useState<CoverageMetric[]>([]);
  const [sourceWarnings, setSourceWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const strategyCompanies = useMemo(
    () => companies.map((company) => ({
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logo_url: company.logo_url,
      is_primary: company.is_primary,
    })),
    [companies]
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setSourceWarnings([]);

      if (!organizationId) {
        setError("No active workspace was resolved for this domain.");
        setLoading(false);
        return;
      }
      if (!SUPABASE_CONFIGURED) {
        setError("Supabase is not configured in this deployment.");
        setLoading(false);
        return;
      }

      try {
        const db = createClient() as any;
        const companyResult = await db
          .from("competitors")
          .select("id,name,slug,domain,logo_url,description,website,is_primary,external_id")
          .eq("organization_id", organizationId)
          .order("is_primary", { ascending: false })
          .order("name", { ascending: true });

        if (companyResult.error) throw new Error(companyResult.error.message);

        const records = (companyResult.data ?? []) as Company[];
        const selected =
          records.find((company) => company.slug === "bureau-veritas" || company.name.toLowerCase() === "bureau veritas") ??
          records.find((company) => company.is_primary) ??
          null;

        if (cancelled) return;
        setCompanies(records);

        if (!selected) {
          setPrimaryCompany(null);
          setCoverage([]);
          setError("Bureau Veritas is not present in the current organization workspace.");
          setLoading(false);
          return;
        }

        // The workspace's primary-company flag is represented by is_primary in
        // the existing competitor registry. The interface labels it as company,
        // not as a primary competitor.
        setPrimaryCompany({ ...selected, is_primary: true });

        const companyIds = [...new Set([selected.slug, selected.external_id].filter(Boolean))] as string[];
        const companyScope = companyIds.length ? companyIds : ["__no_company__"];

        const [
          developmentsById,
          developmentsByName,
          newsEvents,
          hiring,
          technologyAssets,
          facilities,
          equipment,
          financialFacts,
          financialSegments,
          financialGuidance,
          financialCommentary,
        ] = await Promise.all([
          countRows(db.from("developments").select("id", { count: "exact", head: true }).in("company_id", companyScope)),
          countRows(db.from("developments").select("id", { count: "exact", head: true }).eq("company_name", selected.name)),
          countRows(db.from("news_events").select("id", { count: "exact", head: true }).in("company_id", companyScope)),
          countRows(db.from("hiring_jobs").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("competitor_id", selected.id).eq("is_active", true)),
          countRows(db.from("technology_assets").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("competitor_id", selected.id).eq("is_active", true)),
          countRows(db.from("industrial_facilities").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("competitor_id", selected.id)),
          countRows(db.from("industrial_equipment_inventory").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("competitor_id", selected.id)),
          countRows(db.from("financial_facts").select("id", { count: "exact", head: true }).eq("competitor_id", selected.id)),
          countRows(db.from("financial_segments").select("id", { count: "exact", head: true }).eq("competitor_id", selected.id)),
          countRows(db.from("financial_guidance").select("id", { count: "exact", head: true }).eq("competitor_id", selected.id)),
          countRows(db.from("financial_commentary").select("id", { count: "exact", head: true }).eq("competitor_id", selected.id)),
        ]);

        if (cancelled) return;

        const developments = developmentsById.count || developmentsByName.count;
        const financial = financialFacts.count + financialSegments.count + financialGuidance.count + financialCommentary.count;
        setCoverage([
          { label: "News & developments", value: developments + newsEvents.count, icon: FileText },
          { label: "Active hiring", value: hiring.count, icon: Users },
          { label: "Tech assets", value: technologyAssets.count, icon: Cpu },
          { label: "Facilities & equipment", value: facilities.count + equipment.count, icon: MapPin },
          { label: "Financial records", value: financial, icon: CircleDollarSign },
        ]);

        const issues: string[] = [];
        if (developmentsById.error || developmentsByName.error) issues.push("developments");
        if (newsEvents.error) issues.push("news events");
        if (hiring.error) issues.push("hiring");
        if (technologyAssets.error) issues.push("technology assets");
        if (facilities.error) issues.push("facilities");
        if (equipment.error) issues.push("equipment");
        if (financialFacts.error) issues.push("financial facts");
        if (financialSegments.error) issues.push("financial segments");
        if (financialGuidance.error) issues.push("financial guidance");
        if (financialCommentary.error) issues.push("financial commentary");
        setSourceWarnings(issues);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Could not load Bureau Veritas intelligence.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [organizationId]);

  const sourceCount = coverage.reduce((sum, item) => sum + item.value, 0);
  const website = primaryCompany ? companyWebsite(primaryCompany) : null;

  if (loading && !primaryCompany) {
    return (
      <div className="flex min-h-[420px] items-center justify-center bg-[#F5F7F9] text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#0F1D32]" />
        <span className="ml-2 text-sm">Connecting to Bureau Veritas intelligence…</span>
      </div>
    );
  }

  if (error && !primaryCompany) {
    return (
      <div className="flex min-h-[420px] items-center justify-center bg-[#F5F7F9] p-6">
        <section className="w-full max-w-xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-amber-800">
            <AlertCircle size={18} />
            <h1 className="font-bold">Company intelligence unavailable</h1>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-600">{error}</p>
          <p className="mt-3 text-xs leading-5 text-slate-400">
            Check the active organization and Supabase connection. No placeholder company figures are used.
          </p>
        </section>
      </div>
    );
  }

  if (!primaryCompany || !organizationId) return null;

  return (
    <div className="min-h-full bg-[#F5F7F9] px-3 py-4 text-slate-900 sm:px-4 lg:px-6">
      <div className="mx-auto max-w-[1800px]">
        <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <CompanyLogo
                name={primaryCompany.name}
                companyId={primaryCompany.id}
                domain={primaryCompany.domain}
                logoUrl={primaryCompany.logo_url}
                size={48}
                className="rounded-xl border border-slate-200"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[19px] font-black tracking-tight text-slate-950 sm:text-[21px]">
                    {primaryCompany.name}
                  </h1>
                  <span className="rounded-full border border-[#D8E2EE] bg-[#EEF3F8] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#0F1D32]">
                    Primary Company
                  </span>
                  {primaryCompany.domain && website && (
                    <a href={website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 hover:text-blue-900">
                      {primaryCompany.domain}<ArrowUpRight size={11} />
                    </a>
                  )}
                </div>
                <p className="mt-1 max-w-3xl text-[11px] leading-5 text-slate-500">
                  {primaryCompany.description || "Primary company workspace · Testing, Inspection and Certification intelligence"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-[10px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1.5 text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Supabase-backed
              </span>
              <span className="hidden sm:inline">{sourceCount.toLocaleString()} source records checked</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
            {coverage.map((entry) => {
              const Icon = entry.icon;
              return (
                <div key={entry.label} className="flex min-w-0 items-center gap-2.5 rounded-lg border border-slate-200 bg-[#F7F9FB] px-3 py-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-white text-slate-600">
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-black tabular-nums text-slate-950">{entry.value.toLocaleString()}</div>
                    <div className="truncate text-[9px] font-semibold text-slate-500">{entry.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {sourceWarnings.length > 0 && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-5 text-amber-800">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>Some source tables could not be read: {sourceWarnings.join(", ")}. Available records remain visible; missing information is not filled with assumptions.</span>
          </div>
        )}

        <LeapStrategyPanel
          organizationId={organizationId}
          primaryCompany={primaryCompany}
          companies={strategyCompanies}
          coverage={coverage}
        />
      </div>
    </div>
  );
}
