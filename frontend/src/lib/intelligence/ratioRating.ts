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
// Compare one observation per other company. Input records are newest first.
export function peerEvidence(r: PillarRecord, universe: PillarRecord[]) {
  const a = r.attributes,
    value = a.value;
  if (
    (a.unit !== "multiple" && a.unit !== "percent") ||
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
  return { median, count: nums.length };
}
