/**
 * Keeps Digital Technology intelligence inside the Technology pillar.
 * Classification uses explicit pillar/category/event fields and known
 * technology-change titles; it deliberately does not scan article summaries,
 * because commercial developments may legitimately mention technology.
 */
function normalizedVisibilityLabel(value: unknown): string {
  return typeof value === "string"
    ? value.toLowerCase().replace(/[_-]+/g, " ").replace(/\\s+/g, " ").trim()
    : "";
}

const DIGITAL_TECHNOLOGY_LABELS = new Set([
  "technology",
  "technology intelligence",
  "digital",
  "digital technology",
  "digital technology intelligence",
  "technology change",
  "technology added",
  "technology removed",
  "technology version changed",
]);

export function isDigitalTechnologyRecord(record: Record<string, unknown>): boolean {
  const pillar = normalizedVisibilityLabel(record.pillar);
  if (pillar === "digital" || pillar === "technology" || pillar === "technology intelligence") return true;

  const classifications = [
    record.category,
    record.event_type,
    record.type,
    record.item_type,
    record.source_type,
  ].map(normalizedVisibilityLabel);

  if (classifications.some((value) => DIGITAL_TECHNOLOGY_LABELS.has(value))) return true;

  const titles = [record.title, record.article_title]
    .filter((value): value is string => typeof value === "string")
    .join(" ");

  return /technology\\s+(added|removed|version changed|changed|detected|updated)\\b/i.test(titles);
}
