import test from "node:test";
import assert from "node:assert/strict";
import { rateRatio } from "../src/lib/intelligence/ratioRating.ts";
function row(companySlug, value, extra = {}) {
  return {
    companySlug,
    sourceTable: "financial_facts",
    attributes: {
      metricName: "Debt / EBITDA",
      unit: "multiple",
      periodType: "annual",
      fiscalYear: 2025,
      value,
      ...extra,
    },
  };
}
test("lower leverage is favorable and the median excludes self and duplicate companies", () => {
  const peers = [row("a", 99), row("b", 2), row("b", 8), row("c", 4)];
  assert.deepEqual(rateRatio(row("a", 1), peers), {
    score: 1,
    median: 3,
    count: 2,
  });
  assert.equal(rateRatio(row("a", 5), peers).score, -1);
  assert.ok(rateRatio(row("a", 3), peers).score === 0);
});
test("higher returns and margins are favorable", () => {
  for (const metricName of ["Return on equity", "Operating margin"]) {
    const a = { metricName, unit: "percent" };
    const peers = [row("b", 12, a), row("c", 15, a)];
    assert.equal(rateRatio(row("a", 20, a), peers).score, 1);
    assert.equal(rateRatio(row("a", -2, a), peers).score, -1);
  }
});
test("missing, invalid, mismatched or insufficient data stays neutral", () => {
  const peers = [row("b", 1), row("c", 2)];
  for (const value of [null, NaN, -1, 0])
    assert.equal(rateRatio(row("a", value), peers), null);
  for (const extra of [
    { periodType: "quarterly" },
    { fiscalYear: 2024 },
    { unit: "percent" },
    { metricName: "Price / book" },
  ])
    assert.equal(rateRatio(row("a", 3), [peers[0], row("c", 4, extra)]), null);
});
test("valuation scores require matching snapshot dates", () => {
  const sample = (slug, value, periodEnd = "2026-12-18") =>
    row(slug, value, {
      metricName: "Trailing P/E ratio",
      periodType: "point_in_time",
      periodEnd,
    });
  const current = sample("a", 17);
  assert.equal(rateRatio(current, [sample("b", 20), sample("c", 24)]).score, 1);
  assert.equal(
    rateRatio(current, [sample("b", 20), sample("c", 24, "2026-11-20")]),
    null,
  );
});
