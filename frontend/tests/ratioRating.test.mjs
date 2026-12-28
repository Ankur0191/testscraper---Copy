import test from "node:test";
import assert from "node:assert/strict";
import { peerEvidence } from "../src/lib/intelligence/ratioRating.ts";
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
test("the median excludes self and duplicate companies", () => {
  const peers = [row("a", 99), row("b", 2), row("b", 8), row("c", 4)];
  assert.deepEqual(peerEvidence(row("a", 1), peers), {
    median: 3,
    count: 2,
  });
  assert.equal("score" in peerEvidence(row("a", 5), peers), false);
});
test("missing, invalid, mismatched or insufficient data stays neutral", () => {
  const peers = [row("b", 1), row("c", 2)];
  for (const value of [null, NaN, -1, 0])
    assert.equal(peerEvidence(row("a", value), peers), null);
  for (const extra of [
    { periodType: "quarterly" },
    { fiscalYear: 2024 },
    { unit: "percent" },
    { metricName: "Price / book" },
  ])
    assert.equal(
      peerEvidence(row("a", 3), [peers[0], row("c", 4, extra)]),
      null,
    );
});
test("valuation scores require matching snapshot dates", () => {
  const sample = (slug, value, periodEnd = "2026-12-18") =>
    row(slug, value, {
      metricName: "Trailing P/E ratio",
      periodType: "point_in_time",
      periodEnd,
    });
  const current = sample("a", 17);
  assert.equal(
    peerEvidence(current, [sample("b", 20), sample("c", 24)]).median,
    22,
  );
  assert.equal(
    peerEvidence(current, [sample("b", 20), sample("c", 24, "2026-11-20")]),
    null,
  );
});
