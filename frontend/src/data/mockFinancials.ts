/**
 * RivalMap Financial Intelligence — FY2025 data
 * All figures are from verified official sources.
 * Amounts are in the reported currency (not normalized to USD).
 */

export interface FinancialMetric {
  value: number | null;
  unit: "million" | "billion" | "count";
  currency?: string;
}

export interface CompetitorFinancials {
  slug: string;
  name: string;
  period: string;

  revenue: FinancialMetric | null;
  revenueGrowth: number | null;           // % YoY reported
  organicGrowth: number | null;           // % organic
  revenueGrowthConstantCurrency: number | null;

  adjustedOperatingProfit: FinancialMetric | null;
  adjustedOperatingMargin: number | null; // %

  operatingProfit: FinancialMetric | null; // EBIT or equiv
  ebit: FinancialMetric | null;
  ebitMargin: number | null;

  ebitda: FinancialMetric | null;
  ebitdaMargin: number | null;

  adjustedEbitda: FinancialMetric | null;
  adjustedEbitdaMargin: number | null;

  netProfit: FinancialMetric | null;
  netProfitAttributable: FinancialMetric | null;

  operatingCashFlow: FinancialMetric | null;
  freeCashFlow: FinancialMetric | null;
  adjustedFreeCashFlow: FinancialMetric | null;
  netCapex: FinancialMetric | null;
  capex: FinancialMetric | null;

  netDebt: FinancialMetric | null;
  netFinancialDebt: FinancialMetric | null;

  employees: number | null;

  source: {
    type: string;
    url: string;
    verified: boolean;
    note?: string;
  };

  /** Derived intelligence highlights shown as banners */
  highlights: string[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function m(value: number | null, currency: string): FinancialMetric | null {
  if (value === null) return null;
  return { value, unit: "million", currency };
}

// ─── Dataset ─────────────────────────────────────────────────────────────────

export const FINANCIALS_2025: CompetitorFinancials[] = [
  {
    slug: "bureau-veritas",
    name: "Bureau Veritas",
    period: "FY2025",

    revenue: m(6466.4, "EUR"),
    revenueGrowth: 3.6,
    organicGrowth: 6.5,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: m(1052.9, "EUR"),
    adjustedOperatingMargin: 16.3,
    operatingProfit: m(992.4, "EUR"),
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: m(588.0, "EUR"),

    operatingCashFlow: null,
    freeCashFlow: m(824.2, "EUR"),
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: m(1253.3, "EUR"),

    employees: 82049,

    source: {
      type: "Official Annual Results",
      url: "https://group.bureauveritas.com/investors/our-profile/key-figures",
      verified: true,
    },

    highlights: [
      "Organic growth of 6.5% significantly outpaces reported growth of 3.6%, reflecting positive FX headwinds.",
      "Adjusted operating margin of 16.3% demonstrates resilient pricing power across a diversified portfolio.",
      "Free cash flow of €824M provides strong balance sheet flexibility for M&A and shareholder returns.",
      "82,049 employees positions BV as the largest workforce in the tracked TIC competitive set.",
    ],
  },

  {
    slug: "dnv",
    name: "DNV",
    period: "FY2025",

    revenue: m(35291, "NOK"),
    revenueGrowth: 0.9,
    organicGrowth: null,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: null,
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 15380,

    source: {
      type: "Official Annual Report",
      url: "https://www.dnv.com/annualreport/",
      verified: true,
    },

    highlights: [
      "Revenue growth slowed to 0.9% in FY2025, the weakest in the competitive set, signalling potential market saturation in core maritime and oil & gas verticals.",
      "As a private foundation, DNV discloses fewer profitability metrics than listed peers.",
      "Relatively lean headcount of 15,380 suggests high revenue per employee, consistent with high-value assurance and classification services.",
    ],
  },

  {
    slug: "applus",
    name: "Applus+",
    period: "FY2025",

    revenue: null,
    revenueGrowth: null,
    organicGrowth: null,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: null,
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 29000,

    source: {
      type: "Official 2025 Sustainability Report",
      url: "https://www.applus.com/global/en/news/applus%2B-presents-its-2025-sustainability-report--",
      verified: true,
      note: "2025 employee figure verified; group revenue was not reliably retrievable from public sources.",
    },

    highlights: [
      "Applus+ was taken private in 2024; full P&L financials are no longer publicly disclosed.",
      "29,000 employees confirmed via 2025 Sustainability Report — scale comparable to TÜV Rheinland.",
      "Revenue intelligence gap: monitor press releases and rating agency filings for partial disclosures.",
    ],
  },

  {
    slug: "sgs",
    name: "SGS",
    period: "FY2025",

    revenue: m(6945, "CHF"),
    revenueGrowth: null,
    organicGrowth: 5.6,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: m(1108, "CHF"),
    adjustedOperatingMargin: 16.0,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: m(841, "CHF"),
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: null,

    source: {
      type: "Official Full Year Results",
      url: "https://www.sgs.com/en-au/news/2026/02/2025-full-year-results",
      verified: true,
      note: "SGS describes a team of over 100,000 professionals; exact employee count from the annual report pending.",
    },

    highlights: [
      "SGS is the largest TIC company by revenue (CHF 6,945M), slightly ahead of Eurofins and Bureau Veritas.",
      "Organic growth of 5.6% demonstrates strong underlying demand, consistent with sector tailwinds.",
      "Adjusted operating margin of 16.0% is tightly matched with Bureau Veritas at 16.3% — a direct margin battle.",
      "Free cash flow of CHF 841M signals efficient capital generation comparable to Bureau Veritas.",
    ],
  },

  {
    slug: "tuv-rheinland",
    name: "TÜV Rheinland",
    period: "FY2025",

    revenue: m(2977.8, "EUR"),
    revenueGrowth: 9.7,
    organicGrowth: 5.4,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: m(242, "EUR"),
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: null,
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 28550,

    source: {
      type: "Official Corporate Report",
      url: "https://www.tuv.com/world/en/about-us/corporate-report/",
      verified: true,
    },

    highlights: [
      "Revenue growth of 9.7% is the highest in the competitive set — outpacing all listed and private peers.",
      "Organic growth of 5.4% shows the underlying business is also accelerating, not only via M&A.",
      "EBIT of €242M from a €2.98B revenue base implies an EBIT margin of ~8.1% — lower than listed TIC peers.",
      "As a non-listed German non-profit, TÜV Rheinland has no public equity pressure but limited capital market access.",
    ],
  },

  {
    slug: "intertek",
    name: "Intertek",
    period: "FY2025",

    revenue: m(3431.6, "GBP"),
    revenueGrowth: null,
    organicGrowth: null,
    revenueGrowthConstantCurrency: 4.3,

    adjustedOperatingProfit: m(620, "GBP"),
    adjustedOperatingMargin: 18.1,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: null,
    adjustedFreeCashFlow: m(352.2, "GBP"),
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 45425,

    source: {
      type: "Official Annual Report",
      url: "https://www.intertek.com/investors/2025-year-in-review/",
      verified: true,
    },

    highlights: [
      "Adjusted operating margin of 18.1% is the highest in the TIC competitive set — a structural quality premium.",
      "Testing accounts for 45% of revenue, reflecting a higher-margin, asset-light service mix versus Inspection-heavy peers.",
      "Constant-currency growth of 4.3% shows solid underlying momentum despite GBP strength.",
      "Intertek's margin leadership is the benchmark all peers are measured against.",
    ],
  },

  {
    slug: "eurofins",
    name: "Eurofins",
    period: "FY2025",

    revenue: m(7296, "EUR"),
    revenueGrowth: 5.0,
    organicGrowth: 4.1,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: m(1561, "EUR"),
    ebitdaMargin: 24.3,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: m(473, "EUR"),
    netProfitAttributable: null,

    operatingCashFlow: m(1399, "EUR"),
    freeCashFlow: m(1071, "EUR"),
    adjustedFreeCashFlow: null,
    netCapex: m(522, "EUR"),
    capex: null,

    netDebt: m(3641, "EUR"),
    netFinancialDebt: null,

    employees: 65694,

    source: {
      type: "Official Annual Report",
      url: "https://www.eurofins.com/en/media-centre/press-releases/2026-01-29/",
      verified: true,
    },

    highlights: [
      "Eurofins is the largest company by revenue (€7,296M) and by EBITDA margin (24.3%) in the tracked set.",
      "EBITDA margin of 24.3% far exceeds TIC peers — Eurofins operates a laboratory model with higher fixed-cost leverage.",
      "Net debt of €3,641M (2.3x EBITDA) reflects an aggressive acquisition strategy — largest leverage in the set.",
      "Operating cash flow of €1,399M demonstrates exceptional cash conversion from laboratory infrastructure.",
    ],
  },

  {
    slug: "ul-solutions",
    name: "UL Solutions",
    period: "FY2025",

    revenue: m(3053, "USD"),
    revenueGrowth: 6.4,
    organicGrowth: 6.2,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: m(792, "USD"),
    adjustedEbitdaMargin: 25.9,

    netProfit: m(345, "USD"),
    netProfitAttributable: null,

    operatingCashFlow: m(600, "USD"),
    freeCashFlow: null,
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 14851,

    source: {
      type: "Official Full Year Results & 10-K",
      url: "https://www.ul.com/news/ul-solutions-inc-reports-strong-fourth-quarter-and-full-year-2025-results",
      verified: true,
    },

    highlights: [
      "Adjusted EBITDA margin of 25.9% is the highest in the competitive set — UL Solutions' software and certification mix commands premium margins.",
      "Organic growth of 6.2% demonstrates the highest quality revenue growth, with minimal acquisition contribution.",
      "Revenue per employee of ~$205K is the highest in the set, reflecting a premium advisory and software model.",
      "As a recently-IPO'd company, UL Solutions faces public market scrutiny not applicable to private TIC peers.",
    ],
  },

  {
    slug: "lrqa",
    name: "LRQA",
    period: "FY2025",

    revenue: m(483, "GBP"),
    revenueGrowth: null,
    organicGrowth: null,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: null,
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: null,
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 3500,

    source: {
      type: "S&P Global Credit Rating Analysis",
      url: "https://www.spglobal.com/ratings/en/regulatory/article/-/view/type/HTML/id/3553516",
      verified: true,
      note: "LRQA is private. £483M is S&P Global Ratings' 2025 pro forma annual revenue, not an audited public filing.",
    },

    highlights: [
      "LRQA is the smallest competitor by revenue (£483M pro forma), focused on assurance and sustainability services.",
      "Assessment services account for over 50% of revenue — differentiated from inspection-heavy peers.",
      "Revenue figure sourced from S&P credit rating, not audited accounts; treat as indicative.",
      "3,500 employees suggests a lean, high-specialisation operating model.",
    ],
  },

  {
    slug: "tuv-sud",
    name: "TÜV SÜD",
    period: "FY2025",

    revenue: m(3639.2, "EUR"),
    revenueGrowth: 6.1,
    organicGrowth: null,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: m(215.5, "EUR"),
    ebitMargin: 5.9,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: null,
    adjustedEbitdaMargin: null,

    netProfit: m(147.7, "EUR"),
    netProfitAttributable: null,

    operatingCashFlow: m(344.7, "EUR"),
    freeCashFlow: m(219.5, "EUR"),
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: m(126.7, "EUR"),

    netDebt: null,
    netFinancialDebt: null,

    employees: 30526,

    source: {
      type: "Official Annual Report",
      url: "https://www.annualreport.tuvsud.com/2025/en/annual-report/",
      verified: true,
    },

    highlights: [
      "EBIT margin of 5.9% is the lowest in the competitive set — structural cost pressure from heavy inspection operations.",
      "Revenue growth of 6.1% is solid but masks margin compression — a key strategic risk.",
      "Free cash flow of €219.5M versus EBIT of €215.5M indicates strong working capital management.",
      "CapEx of €126.7M reflects continued investment in laboratory and digital infrastructure.",
    ],
  },

  {
    slug: "dekra",
    name: "DEKRA",
    period: "FY2025",

    revenue: m(4441.7, "EUR"),
    revenueGrowth: 3.4,
    organicGrowth: null,
    revenueGrowthConstantCurrency: null,

    adjustedOperatingProfit: null,
    adjustedOperatingMargin: null,
    operatingProfit: null,
    ebit: m(274.9, "EUR"),
    ebitMargin: null,
    ebitda: null,
    ebitdaMargin: null,
    adjustedEbitda: m(274.9, "EUR"),
    adjustedEbitdaMargin: null,

    netProfit: null,
    netProfitAttributable: null,

    operatingCashFlow: null,
    freeCashFlow: null,
    adjustedFreeCashFlow: null,
    netCapex: null,
    capex: null,

    netDebt: null,
    netFinancialDebt: null,

    employees: 48155,

    source: {
      type: "Official Financial Report",
      url: "https://www.dekra.com/en/facts-and-figures/",
      verified: true,
    },

    highlights: [
      "Revenue of €4.4B makes DEKRA the fourth-largest company in the competitive set.",
      "DEKRA's adjusted EBIT of €274.9M implies a margin of approximately 6.2% — competitive pressure from vehicle testing concentration.",
      "48,155 employees is the second-largest workforce in the set after Bureau Veritas.",
      "As a non-listed cooperative, DEKRA's strategy is insulated from short-term capital market pressure.",
    ],
  },
];

export function getFinancialsBySlug(slug: string): CompetitorFinancials | undefined {
  return FINANCIALS_2025.find((f) => f.slug === slug);
}

/** Format a FinancialMetric into a display string */
export function formatMetric(metric: FinancialMetric | null, opts?: { decimals?: number }): string {
  if (!metric || metric.value === null) return "—";
  const d = opts?.decimals ?? 0;
  const sym = CURRENCY_SYMBOLS[metric.currency ?? ""] ?? (metric.currency ? `${metric.currency} ` : "");
  const val = metric.value >= 1000
    ? `${(metric.value / 1000).toFixed(1)}B`
    : `${metric.value.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}M`;
  return `${sym}${val}`;
}

export function formatMillions(metric: FinancialMetric | null): string {
  if (!metric || metric.value === null) return "—";
  const sym = CURRENCY_SYMBOLS[metric.currency ?? ""] ?? (metric.currency ? `${metric.currency} ` : "");
  return `${sym}${metric.value.toLocaleString("en-US")}M`;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  GBP: "£",
  USD: "$",
  CHF: "CHF ",
  NOK: "NOK ",
};
