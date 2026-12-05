import type { CompetitorFinancials, FinancialMetric } from "@/data/mockFinancials";

type DbRow = Record<string, any>;

function metric(row: DbRow | undefined): FinancialMetric | null {
  if (!row || row.value == null) return null;
  const value = Number(row.value);
  if (!Number.isFinite(value)) return null;
  if (row.unit === "currency") {
    return { value: value / 1_000_000, unit: "million", currency: row.original_currency || undefined };
  }
  if (row.unit === "count") return { value, unit: "count" };
  return null;
}

function numeric(row: DbRow | undefined): number | null {
  if (!row || row.value == null) return null;
  const value = Number(row.value);
  return Number.isFinite(value) ? value : null;
}

function factFor(
  rows: DbRow[],
  codes: string[],
  fiscalYear: number | null,
  preferredPeriod: "annual" | "point_in_time" = "annual",
): DbRow | undefined {
  const candidates = rows.filter((row) =>
    codes.includes(String(row.metric_code)) &&
    row.period_type === preferredPeriod &&
    (fiscalYear == null || Number(row.fiscal_year) === fiscalYear)
  );
  return candidates.sort((a, b) =>
    String(b.fiscal_period || "").localeCompare(String(a.fiscal_period || ""))
  )[0];
}

function sourceFor(rows: DbRow[], fiscalYear: number | null): DbRow | undefined {
  const candidates = rows.filter((row) => {
    const sourceClass = String(row.metadata?.source_class || "");
    return !sourceClass.includes("market_data_vendor");
  });
  return candidates.sort((a, b) => {
    const yearA = Number(a.fiscal_year || 0) === fiscalYear ? 1 : 0;
    const yearB = Number(b.fiscal_year || 0) === fiscalYear ? 1 : 0;
    if (yearA !== yearB) return yearB - yearA;
    return Number(b.reliability_score || 0) - Number(a.reliability_score || 0);
  })[0] || rows[0];
}

function makeHighlights(
  period: string,
  revenueGrowth: number | null,
  organicGrowth: number | null,
  adjustedOperatingMargin: number | null,
  ebitdaMargin: number | null,
): string[] {
  const items: string[] = [];
  if (revenueGrowth != null) items.push(`Reported revenue growth was ${revenueGrowth.toFixed(1)}% in ${period}.`);
  if (organicGrowth != null) items.push(`Organic revenue growth was ${organicGrowth.toFixed(1)}% in ${period}.`);
  if (adjustedOperatingMargin != null) items.push(`Adjusted operating margin was ${adjustedOperatingMargin.toFixed(1)}% in ${period}.`);
  if (ebitdaMargin != null) items.push(`EBITDA margin was ${ebitdaMargin.toFixed(1)}% in ${period}.`);
  return items;
}

/**
 * Build the Financial Intelligence company universe from the canonical
 * Supabase tables. Financial amounts stay in their reported currencies;
 * display conversion is handled by FinancialCurrencyContext.
 */
export async function loadFinancialUniverse(
  supabase: any,
  organizationId: string,
): Promise<CompetitorFinancials[]> {
  const { data: companyRows, error: companyError } = await supabase
    .from("competitors")
    .select("id,name,slug,domain,website,employees_raw,revenue_raw,is_tracked")
    .eq("organization_id", organizationId)
    .order("name", { ascending: true });

  if (companyError) throw new Error("Could not load TIC companies: " + companyError.message);
  const companies = (companyRows || []) as DbRow[];
  if (!companies.length) return [];

  const ids = companies.map((company) => String(company.id));
  const [{ data: factRows, error: factError }, { data: sourceRows, error: sourceError }] = await Promise.all([
    supabase.from("financial_facts").select("*").in("competitor_id", ids).limit(5000),
    supabase.from("financial_sources").select("*").in("competitor_id", ids).limit(1000),
  ]);

  if (factError) throw new Error("Could not load normalized financial facts: " + factError.message);
  if (sourceError) throw new Error("Could not load financial source records: " + sourceError.message);

  const facts = (factRows || []) as DbRow[];
  const sources = (sourceRows || []) as DbRow[];

  return companies.map((company) => {
    const companyFacts = facts.filter((row) => String(row.competitor_id) === String(company.id));
    const companySources = sources.filter((row) => String(row.competitor_id) === String(company.id));
    const annualYears = companyFacts
      .filter((row) => row.period_type === "annual" && row.fiscal_year != null)
      .map((row) => Number(row.fiscal_year))
      .filter(Number.isFinite);
    const revenueYears = companyFacts
      .filter((row) => row.metric_code === "revenue" && row.period_type === "annual" && row.fiscal_year != null)
      .map((row) => Number(row.fiscal_year))
      .filter(Number.isFinite);
    const fiscalYear = revenueYears.length ? Math.max(...revenueYears) : annualYears.length ? Math.max(...annualYears) : null;
    const pointInTimeYear = companyFacts
      .filter((row) => row.period_type === "point_in_time" && row.fiscal_year != null)
      .map((row) => Number(row.fiscal_year))
      .filter(Number.isFinite);
    const employeeYear = pointInTimeYear.length ? Math.max(...pointInTimeYear) : fiscalYear;

    const annual = (codes: string[]) => factFor(companyFacts, codes, fiscalYear, "annual");
    const point = (codes: string[]) => factFor(companyFacts, codes, employeeYear, "point_in_time");
    const revenueFact = annual(["revenue"]);
    const revenueCurrency = revenueFact?.original_currency || null;

    const revenueGrowth = numeric(annual(["revenue_growth"]));
    const organicGrowth = numeric(annual(["organic_growth"]));
    const revenueAmount = numeric(revenueFact);
    const adjustedOperatingProfitFact = annual(["adjusted_operating_profit", "adjusted_ebit"]);
    const operatingProfitFact = annual(["operating_profit", "ebit"]);
    const ebitdaFact = annual(["ebitda"]);
    const adjustedEbitdaFact = annual(["adjusted_ebitda"]);
    const ratioFromProfit = (profit: DbRow | undefined) => {
      const amount = numeric(profit);
      return amount != null && revenueAmount != null && revenueAmount !== 0
        ? (amount / revenueAmount) * 100
        : null;
    };
    const adjustedOperatingMargin = numeric(annual(["adjusted_operating_margin", "adjusted_ebit_margin"])) ??
      ratioFromProfit(adjustedOperatingProfitFact);
    const adjustedEbitdaMargin = numeric(annual(["adjusted_ebitda_margin"])) ??
      ratioFromProfit(adjustedEbitdaFact);
    const ebitdaMargin = numeric(annual(["ebitda_margin"])) ?? ratioFromProfit(ebitdaFact);
    const ebitMargin = numeric(annual(["ebit_margin"])) ?? ratioFromProfit(operatingProfitFact);

    const source = sourceFor(companySources, fiscalYear);
    const sourceMetadata = (source?.metadata || {}) as DbRow;
    const sourceName = source?.title || company.name + " financial disclosures";
    const sourceType = String(source?.source_type || "financial_disclosure").replace(/_/g, " ");
    const sourceVerified = Number(source?.reliability_score || 0) >= 0.95 &&
      !String(sourceMetadata.source_class || "").includes("market_data_vendor");

    const period = fiscalYear ? `FY${fiscalYear}` : "Latest available disclosure";
    const sourceNote = !revenueFact
      ? "No normalized annual revenue fact is currently available in Supabase for this company. Review the registered source records before interpreting missing values."
      : (sourceMetadata.note ? String(sourceMetadata.note) : undefined);

    const employeesFact = point(["employees"]) || annual(["employees"]);
    const employeeValue = numeric(employeesFact) ?? (company.employees_raw != null ? Number(company.employees_raw) : null);
    const financial: CompetitorFinancials = {
      slug: String(company.slug),
      name: String(company.name),
      period,
      revenue: metric(revenueFact),
      revenueGrowth,
      organicGrowth,
      revenueGrowthConstantCurrency: numeric(annual(["revenue_growth_constant_currency"])),
      adjustedOperatingProfit: metric(adjustedOperatingProfitFact),
      adjustedOperatingMargin,
      operatingProfit: metric(operatingProfitFact),
      ebit: metric(annual(["ebit"])),
      ebitMargin,
      ebitda: metric(annual(["ebitda"])),
      ebitdaMargin,
      adjustedEbitda: metric(annual(["adjusted_ebitda"])),
      adjustedEbitdaMargin,
      netProfit: metric(annual(["net_income", "net_profit"])),
      netProfitAttributable: metric(annual(["net_income_attributable", "net_profit_attributable"])),
      operatingCashFlow: metric(annual(["operating_cash_flow"])),
      freeCashFlow: metric(annual(["free_cash_flow"])),
      adjustedFreeCashFlow: metric(annual(["adjusted_free_cash_flow"])),
      netCapex: metric(annual(["net_capex"])),
      capex: metric(annual(["capex"])),
      netDebt: metric(point(["net_debt"])),
      netFinancialDebt: metric(point(["adjusted_net_financial_debt", "net_financial_debt"])),
      employees: employeeValue != null && Number.isFinite(employeeValue) ? employeeValue : null,
      source: {
        type: source ? sourceType : "Supabase financial coverage",
        url: source?.url || company.website || "https://" + String(company.domain || ""),
        verified: sourceVerified,
        note: sourceNote,
      },
      highlights: makeHighlights(period, revenueGrowth, organicGrowth, adjustedOperatingMargin, ebitdaMargin ?? adjustedEbitdaMargin),
    };
    return financial;
  });
}
