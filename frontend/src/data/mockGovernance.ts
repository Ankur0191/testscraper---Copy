// ── Mock Governance Data ──────────────────────────────────────────────────────
// DEMO DATA — illustrative only. Not sourced from real records.
//
// Mock data integrity rules applied throughout this file:
//   - source.type is always "demo"
//   - source.url is always undefined (no invented URLs)
//   - source.publishedAt is always undefined (no invented dates)
//   - source.extractedEvidence is always undefined (no fabricated quotes)
//   - Names and roles are plausible but not verified from any document
//   - Percentages shown are illustrative; do not use for investment decisions
//
// STAGE 4: Replace getMockGovernance() with an API call to
//   GET /api/competitors/:id/governance
// which returns the same GovernanceIntelligence shape from Supabase tables.

import type {
  GovernanceIntelligence,
  GovernancePerson,
  GovernanceShareholder,
  IntelligenceSource,
} from "@/lib/intelligence/types";

const demoSource = (id: string, company: string, section: string): IntelligenceSource => ({
  id: `demo-src-${id}`,
  title: `${company} ${section} — Demo Record`,
  url: undefined,
  type: "demo",
  publishedAt: undefined,
  extractedEvidence: undefined,
});

// ── SGS ───────────────────────────────────────────────────────────────────────
const SGS_BOARD: GovernancePerson[] = [
  { id: "sgs-b1", name: "Gilbert Ghostine", role: "Chairman of the Board", subRole: "Non-executive", since: "2021", source: demoSource("sgs-b1", "SGS", "Board"), highlight: { importance: "high", signalType: "watch", reason: "Long-tenure chairman — demo" } },
  { id: "sgs-b2", name: "Heinrich Henckel", role: "Vice Chairman", subRole: "Non-executive", since: "2019", source: demoSource("sgs-b2", "SGS", "Board") },
  { id: "sgs-b3", name: "Ian Gallienne", role: "Board Member", subRole: "Non-executive", since: "2018", source: demoSource("sgs-b3", "SGS", "Board") },
  { id: "sgs-b4", name: "Shlomo Yanai", role: "Board Member", subRole: "Independent", since: "2020", source: demoSource("sgs-b4", "SGS", "Board") },
  { id: "sgs-b5", name: "Céline Garnier", role: "Board Member", subRole: "Independent", since: "2022", source: demoSource("sgs-b5", "SGS", "Board"), highlight: { importance: "medium", signalType: "new", reason: "Relatively recent appointment — demo" } },
  { id: "sgs-b6", name: "Kory Sorensen", role: "Board Member", subRole: "Independent", since: "2021", source: demoSource("sgs-b6", "SGS", "Board") },
  { id: "sgs-b7", name: "Jan Brakmann", role: "Board Member", subRole: "Non-executive", since: "2017", source: demoSource("sgs-b7", "SGS", "Board") },
  { id: "sgs-b8", name: "Johannes Maret", role: "Board Member", subRole: "Independent", since: "2023", source: demoSource("sgs-b8", "SGS", "Board"), highlight: { importance: "medium", signalType: "new", reason: "Recent appointment — demo" } },
  { id: "sgs-b9", name: "Peter Kalantzis", role: "Board Member", subRole: "Executive", since: "2020", source: demoSource("sgs-b9", "SGS", "Board") },
];

const SGS_EXECUTIVES: GovernancePerson[] = [
  { id: "sgs-e1", name: "Frankie Ng", role: "Chief Executive Officer", subRole: "Executive", since: "2013", source: demoSource("sgs-e1", "SGS", "Executive") },
  { id: "sgs-e2", name: "Dominik de Daniel", role: "Chief Financial Officer", subRole: "Executive", since: "2018", source: demoSource("sgs-e2", "SGS", "Executive") },
  { id: "sgs-e3", name: "Yves Bugmann", role: "Chief Legal Officer", subRole: "Executive", since: "2016", source: demoSource("sgs-e3", "SGS", "Executive") },
  { id: "sgs-e4", name: "Head of Connectivity & Products", role: "Division CEO", subRole: "Executive", since: "2019", source: demoSource("sgs-e4", "SGS", "Executive") },
  { id: "sgs-e5", name: "Head of Health & Nutrition", role: "Division CEO", subRole: "Executive", since: "2020", source: demoSource("sgs-e5", "SGS", "Executive") },
  { id: "sgs-e6", name: "Head of Natural Resources", role: "Division CEO", subRole: "Executive", since: "2017", source: demoSource("sgs-e6", "SGS", "Executive") },
  { id: "sgs-e7", name: "Head of Environment H&S", role: "Division CEO", subRole: "Executive", since: "2021", source: demoSource("sgs-e7", "SGS", "Executive") },
  { id: "sgs-e8", name: "Chief People Officer", role: "Chief People Officer", subRole: "Executive", since: "2022", source: demoSource("sgs-e8", "SGS", "Executive") },
];

const SGS_SHAREHOLDERS: GovernanceShareholder[] = [
  { id: "sgs-sh1", name: "Groupe Bruxelles Lambert", percentage: 14.34, asOfDate: undefined, source: demoSource("sgs-sh1", "SGS", "Shareholder"), highlight: { importance: "high", signalType: "watch", reason: "Largest institutional holder — demo" } },
  { id: "sgs-sh2", name: "T. Rowe Price Associates", percentage: 8.21, source: demoSource("sgs-sh2", "SGS", "Shareholder") },
  { id: "sgs-sh3", name: "BlackRock Inc", percentage: 5.18, source: demoSource("sgs-sh3", "SGS", "Shareholder") },
  { id: "sgs-sh4", name: "Norges Bank", percentage: 3.42, source: demoSource("sgs-sh4", "SGS", "Shareholder") },
  { id: "sgs-sh5", name: "The Vanguard Group", percentage: 2.87, source: demoSource("sgs-sh5", "SGS", "Shareholder") },
  { id: "sgs-sh6", name: "Capital Research Global", percentage: 2.51, source: demoSource("sgs-sh6", "SGS", "Shareholder") },
  { id: "sgs-sh7", name: "Artisan Partners", percentage: 2.14, source: demoSource("sgs-sh7", "SGS", "Shareholder") },
  { id: "sgs-sh8", name: "Schroders PLC", percentage: 1.88, source: demoSource("sgs-sh8", "SGS", "Shareholder") },
  { id: "sgs-sh9", name: "UBS Asset Management", percentage: 1.55, source: demoSource("sgs-sh9", "SGS", "Shareholder") },
  { id: "sgs-sh10", name: "Fidelity International", percentage: 1.21, source: demoSource("sgs-sh10", "SGS", "Shareholder") },
];

// ── Bureau Veritas ────────────────────────────────────────────────────────────
const BV_BOARD: GovernancePerson[] = [
  { id: "bv-b1", name: "Aldo Cardoso", role: "Chairman of the Board", subRole: "Non-executive", since: "2012", source: demoSource("bv-b1", "Bureau Veritas", "Board"), highlight: { importance: "high", signalType: "watch", reason: "Long-standing chairman — demo" } },
  { id: "bv-b2", name: "Hinda Gharbi", role: "Chief Executive Officer", subRole: "Executive", since: "2023", source: demoSource("bv-b2", "Bureau Veritas", "Board"), highlight: { importance: "high", signalType: "new", reason: "CEO appointed 2023 — demo" } },
  { id: "bv-b3", name: "Board Member A", role: "Board Member", subRole: "Independent", since: "2018", source: demoSource("bv-b3", "Bureau Veritas", "Board") },
  { id: "bv-b4", name: "Board Member B", role: "Board Member", subRole: "Independent", since: "2019", source: demoSource("bv-b4", "Bureau Veritas", "Board") },
  { id: "bv-b5", name: "Board Member C", role: "Board Member", subRole: "Non-executive", since: "2016", source: demoSource("bv-b5", "Bureau Veritas", "Board") },
  { id: "bv-b6", name: "Board Member D", role: "Board Member", subRole: "Independent", since: "2021", source: demoSource("bv-b6", "Bureau Veritas", "Board") },
  { id: "bv-b7", name: "Board Member E", role: "Board Member", subRole: "Independent", since: "2022", source: demoSource("bv-b7", "Bureau Veritas", "Board") },
];

const BV_EXECUTIVES: GovernancePerson[] = [
  { id: "bv-e1", name: "Hinda Gharbi", role: "Chief Executive Officer", subRole: "Executive", since: "2023", source: demoSource("bv-e1", "Bureau Veritas", "Executive") },
  { id: "bv-e2", name: "Chief Financial Officer", role: "Chief Financial Officer", subRole: "Executive", since: "2020", source: demoSource("bv-e2", "Bureau Veritas", "Executive") },
  { id: "bv-e3", name: "Chief Operating Officer", role: "Chief Operating Officer", subRole: "Executive", since: "2019", source: demoSource("bv-e3", "Bureau Veritas", "Executive") },
  { id: "bv-e4", name: "Chief People Officer", role: "Chief People Officer", subRole: "Executive", since: "2021", source: demoSource("bv-e4", "Bureau Veritas", "Executive") },
  { id: "bv-e5", name: "Chief Strategy Officer", role: "Chief Strategy Officer", subRole: "Executive", since: "2022", source: demoSource("bv-e5", "Bureau Veritas", "Executive") },
];

const BV_SHAREHOLDERS: GovernanceShareholder[] = [
  { id: "bv-sh1", name: "Wendel SE", percentage: 26.73, source: demoSource("bv-sh1", "Bureau Veritas", "Shareholder"), highlight: { importance: "high", signalType: "watch", reason: "Controlling shareholder — demo" } },
  { id: "bv-sh2", name: "BlackRock Inc", percentage: 5.42, source: demoSource("bv-sh2", "Bureau Veritas", "Shareholder") },
  { id: "bv-sh3", name: "Norges Bank", percentage: 3.18, source: demoSource("bv-sh3", "Bureau Veritas", "Shareholder") },
  { id: "bv-sh4", name: "The Vanguard Group", percentage: 2.91, source: demoSource("bv-sh4", "Bureau Veritas", "Shareholder") },
  { id: "bv-sh5", name: "Amundi Asset Management", percentage: 2.64, source: demoSource("bv-sh5", "Bureau Veritas", "Shareholder") },
  { id: "bv-sh6", name: "Capital Group Companies", percentage: 2.11, source: demoSource("bv-sh6", "Bureau Veritas", "Shareholder") },
];

// ── Helper for shorter governance records (other competitors) ─────────────────
const shortBoard = (slug: string, company: string, members: string[]): GovernancePerson[] =>
  members.map((name, i) => ({
    id: `${slug}-b${i + 1}`,
    name,
    role: i === 0 ? "Chairman" : "Board Member",
    subRole: i === 0 ? "Non-executive" : "Independent",
    since: String(2017 + (i % 6)),
    source: demoSource(`${slug}-b${i + 1}`, company, "Board"),
  }));

const shortExecs = (slug: string, company: string, roles: string[]): GovernancePerson[] =>
  roles.map((role, i) => ({
    id: `${slug}-e${i + 1}`,
    name: role,
    role,
    subRole: "Executive",
    since: String(2016 + (i % 7)),
    source: demoSource(`${slug}-e${i + 1}`, company, "Executive"),
  }));

const shortShareholders = (slug: string, company: string, holders: { name: string; pct: number }[]): GovernanceShareholder[] =>
  holders.map((h, i) => ({
    id: `${slug}-sh${i + 1}`,
    name: h.name,
    percentage: h.pct,
    source: demoSource(`${slug}-sh${i + 1}`, company, "Shareholder"),
  }));

// ── All 11 Competitors ────────────────────────────────────────────────────────
const MOCK_GOVERNANCE: Record<string, GovernanceIntelligence> = {
  "sgs": {
    boardMembers: SGS_BOARD,
    executives: SGS_EXECUTIVES,
    shareholders: SGS_SHAREHOLDERS,
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: {
      boardCount: SGS_BOARD.length,
      executiveCount: SGS_EXECUTIVES.length,
      csuiteCount: 3,
      largestShareholder: "Groupe Bruxelles Lambert",
      ownershipConcentration: parseFloat(
        SGS_SHAREHOLDERS.slice(0, 5).reduce((s, h) => s + h.percentage, 0).toFixed(2)
      ),
    },
  },
  "bureau-veritas": {
    boardMembers: BV_BOARD,
    executives: BV_EXECUTIVES,
    shareholders: BV_SHAREHOLDERS,
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: {
      boardCount: BV_BOARD.length,
      executiveCount: BV_EXECUTIVES.length,
      csuiteCount: 3,
      largestShareholder: "Wendel SE",
      ownershipConcentration: parseFloat(
        BV_SHAREHOLDERS.slice(0, 5).reduce((s, h) => s + h.percentage, 0).toFixed(2)
      ),
    },
  },
  "intertek": {
    boardMembers: shortBoard("intertek", "Intertek", ["André Lacroix", "Board Member B", "Board Member C", "Board Member D", "Board Member E"]),
    executives: shortExecs("intertek", "Intertek", ["Chief Executive Officer", "Chief Financial Officer", "Chief Operating Officer"]),
    shareholders: shortShareholders("intertek", "Intertek", [
      { name: "BlackRock Inc", pct: 7.12 }, { name: "The Vanguard Group", pct: 4.21 },
      { name: "Norges Bank", pct: 3.55 }, { name: "Schroders", pct: 2.88 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 5, executiveCount: 3, csuiteCount: 2, largestShareholder: "BlackRock Inc", ownershipConcentration: 17.76 },
  },
  "tuv-sud": {
    boardMembers: shortBoard("tuv-sud", "TÜV SÜD", ["Supervisory Board Chair", "Member A", "Member B", "Member C"]),
    executives: shortExecs("tuv-sud", "TÜV SÜD", ["Chief Executive Officer", "Chief Financial Officer", "Chief Digital Officer"]),
    shareholders: shortShareholders("tuv-sud", "TÜV SÜD", [
      { name: "TÜV SÜD e.V.", pct: 100 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 4, executiveCount: 3, csuiteCount: 2, largestShareholder: "TÜV SÜD e.V.", ownershipConcentration: 100 },
  },
  "tuv-rheinland": {
    boardMembers: shortBoard("tuv-rheinland", "TÜV Rheinland", ["Board Chair", "Member A", "Member B", "Member C"]),
    executives: shortExecs("tuv-rheinland", "TÜV Rheinland", ["Chief Executive Officer", "Chief Financial Officer"]),
    shareholders: shortShareholders("tuv-rheinland", "TÜV Rheinland", [
      { name: "TÜV Rheinland e.V.", pct: 100 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 4, executiveCount: 2, csuiteCount: 2, largestShareholder: "TÜV Rheinland e.V.", ownershipConcentration: 100 },
  },
  "dekra": {
    boardMembers: shortBoard("dekra", "DEKRA", ["Supervisory Chair", "Member A", "Member B", "Member C", "Member D"]),
    executives: shortExecs("dekra", "DEKRA", ["Chief Executive Officer", "Chief Financial Officer", "Chief Operating Officer"]),
    shareholders: shortShareholders("dekra", "DEKRA", [
      { name: "DEKRA e.V.", pct: 100 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 5, executiveCount: 3, csuiteCount: 2, largestShareholder: "DEKRA e.V.", ownershipConcentration: 100 },
  },
  "dnv": {
    boardMembers: shortBoard("dnv", "DNV", ["Board Chair", "Member A", "Member B", "Member C", "Member D"]),
    executives: shortExecs("dnv", "DNV", ["Chief Executive Officer", "Chief Financial Officer", "Chief Strategy Officer"]),
    shareholders: shortShareholders("dnv", "DNV", [
      { name: "Det Norske Veritas Foundation", pct: 100 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 5, executiveCount: 3, csuiteCount: 2, largestShareholder: "Det Norske Veritas Foundation", ownershipConcentration: 100 },
  },
  "ul-solutions": {
    boardMembers: shortBoard("ul-solutions", "UL Solutions", ["Board Chair", "Member A", "Member B", "Member C", "Member D", "Member E"]),
    executives: shortExecs("ul-solutions", "UL Solutions", ["Chief Executive Officer", "Chief Financial Officer", "Chief Operating Officer"]),
    shareholders: shortShareholders("ul-solutions", "UL Solutions", [
      { name: "UL Inc.", pct: 87.4 }, { name: "Public Float", pct: 12.6 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 6, executiveCount: 3, csuiteCount: 2, largestShareholder: "UL Inc.", ownershipConcentration: 87.4 },
  },
  "applus": {
    boardMembers: shortBoard("applus", "Applus+", ["Board Chair", "Member A", "Member B", "Member C", "Member D"]),
    executives: shortExecs("applus", "Applus+", ["Chief Executive Officer", "Chief Financial Officer"]),
    shareholders: shortShareholders("applus", "Applus+", [
      { name: "TDR Capital", pct: 46.2 }, { name: "Institutional Investors", pct: 38.1 }, { name: "Other", pct: 15.7 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 5, executiveCount: 2, csuiteCount: 2, largestShareholder: "TDR Capital", ownershipConcentration: 84.3 },
  },
  "eurofins": {
    boardMembers: shortBoard("eurofins", "Eurofins", ["Gilles Martin", "Member A", "Member B", "Member C", "Member D"]),
    executives: shortExecs("eurofins", "Eurofins", ["Chief Executive Officer", "Chief Financial Officer", "Chief Operating Officer"]),
    shareholders: shortShareholders("eurofins", "Eurofins", [
      { name: "Gilles Martin (founder)", pct: 37.2 }, { name: "BlackRock Inc", pct: 4.88 },
      { name: "The Vanguard Group", pct: 3.21 }, { name: "Norges Bank", pct: 2.54 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 5, executiveCount: 3, csuiteCount: 2, largestShareholder: "Gilles Martin (founder)", ownershipConcentration: 47.83 },
  },
  "lrqa": {
    boardMembers: shortBoard("lrqa", "LRQA", ["Board Chair", "Member A", "Member B", "Member C"]),
    executives: shortExecs("lrqa", "LRQA", ["Chief Executive Officer", "Chief Financial Officer"]),
    shareholders: shortShareholders("lrqa", "LRQA", [
      { name: "Goldman Sachs Asset Management", pct: 100 },
    ]),
    updatedAt: "2026-01-01T00:00:00Z",
    metrics: { boardCount: 4, executiveCount: 2, csuiteCount: 2, largestShareholder: "Goldman Sachs Asset Management", ownershipConcentration: 100 },
  },
};

export function getMockGovernance(slug: string): GovernanceIntelligence | undefined {
  return MOCK_GOVERNANCE[slug];
}

export { MOCK_GOVERNANCE };
