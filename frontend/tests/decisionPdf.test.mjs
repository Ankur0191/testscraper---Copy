import test from "node:test";
import assert from "node:assert/strict";
import { decisionPdf, sections } from "../src/lib/ai/decisionPdf.ts";

const doc = {
  title: "Action plan",
  created: "2026-12-28",
  sources: [{ title: "Announcement", url: "https://example.org/news" }],
  body: "# Action plan\n## 1. Review\n**Owner:** Strategy [0]\n---\n**References:**\n[0] Announcement",
};

test("normalize legacy citations and remove duplicate references", () => {
  assert.deepEqual(sections(doc.body, doc.title), [
    { heading: "Review", lines: ["Owner: Strategy [1]"] },
  ]);
});

test("inline citation and source row both link to the supplied URL", () => {
  const pdf = decisionPdf(doc, "https://demo.rivalmap.ai");
  const raw = pdf.output();
  assert.equal(pdf.getNumberOfPages(), 1);
  assert.equal(raw.split("https://example.org/news").length - 1, 2);
});

test("unsafe links are inert and long documents paginate", () => {
  const pdf = decisionPdf(
    {
      ...doc,
      body: "## Review\n" + "Evidence [1]\n".repeat(90),
      sources: [{ title: "Invalid", url: "javascript:alert(1)" }],
    },
    "https://demo.rivalmap.ai",
  );
  assert.ok(pdf.getNumberOfPages() > 1);
  assert.ok(!pdf.output().includes("javascript:"));
});
