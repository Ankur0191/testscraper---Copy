import type { PillarRecord } from "./pillarWorkspace";

export function metricName(r: PillarRecord) {
  return String(r.attributes.metricName || r.title).replaceAll("_", " ");
}
export function period(r: PillarRecord) {
  const { fiscalYear, fiscalPeriod, periodType } = r.attributes;
  return (
    [
      fiscalYear ? "FY " + fiscalYear : "",
      fiscalPeriod &&
      !["annual", "FY", "FY" + fiscalYear, "FY " + fiscalYear].includes(
        String(fiscalPeriod),
      )
        ? fiscalPeriod
        : periodType === "annual"
          ? ""
          : periodType,
    ]
      .filter(Boolean)
      .join(" · ")
      .replaceAll("_", " ") || "Period unavailable"
  );
}
export function group(r: PillarRecord) {
  const name = metricName(r);
  if (
    /debt\s*(\/|to)|return on|liquidity|quick ratio|current ratio|interest coverage/i.test(
      name,
    )
  )
    return "Returns & debt";
  if (
    r.attributes.unit === "multiple" ||
    /capitalization|market cap|enterprise value|close price|share price/i.test(
      name,
    )
  )
    return "Market valuation";
  return "Operating results";
}
function direction(r: PillarRecord) {
  const name = metricName(r).toLowerCase();
  if (
    r.attributes.unit === "percent" &&
    /margin|return on|revenue growth|organic growth/.test(name)
  )
    return 1;
  if (r.attributes.unit !== "multiple") return 0;
  if (/current ratio|quick ratio|interest coverage/.test(name)) return 1;
  if (/debt\s*(\/|to)|^ev\s*\/|p\s*\/\s*e\b|^price\s*\/|^peg ratio/.test(name))
    return -1;
  return 0;
}

// Compare one observation per other company. Input records are newest first.
export function rateRatio(r: PillarRecord, universe: PillarRecord[]) {
  const a = r.attributes,
    d = direction(r),
    value = a.value;
  if (
    !d ||
    !r.companySlug ||
    !a.fiscalYear ||
    !a.periodType ||
    typeof value !== "number" ||
    !Number.isFinite(value)
  )
    return null;
  if (a.periodType !== "annual" && !a.fiscalPeriod && !a.periodEnd) return null;
  const valid = (n: unknown): n is number =>
    typeof n === "number" &&
    Number.isFinite(n) &&
    (a.unit !== "multiple" || n > 0);
  if (!valid(value)) return null;
  const peers = new Map<string, number>();
  for (const p of universe) {
    const b = p.attributes;
    if (
      !p.companySlug ||
      p.companySlug === r.companySlug ||
      peers.has(p.companySlug) ||
      p.sourceTable !== "financial_facts"
    )
      continue;
    if (
      (a.metricCode || metricName(r)) !== (b.metricCode || metricName(p)) ||
      a.unit !== b.unit ||
      a.fiscalYear !== b.fiscalYear ||
      a.periodType !== b.periodType
    )
      continue;
    if (
      a.periodType !== "annual" &&
      (a.fiscalPeriod !== b.fiscalPeriod || a.periodEnd !== b.periodEnd)
    )
      continue;
    if (valid(b.value)) peers.set(p.companySlug, b.value);
  }
  const nums = [...peers.values()].sort((x, y) => x - y);
  if (nums.length < 2) return null;
  const mid = Math.floor(nums.length / 2);
  const median = (nums[mid] + nums[Math.floor((nums.length - 1) / 2)]) / 2;
  const diff = Number(value.toFixed(2)) - Number(median.toFixed(2));
  return { score: Math.sign(diff) * d, median, count: nums.length };
}
