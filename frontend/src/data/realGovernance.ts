/**
 * REAL governance data — sourced directly from official company websites.
 * This is NOT mock data. isMock = false for these companies.
 *
 * Companies covered: SGS, Intertek, Applus+
 * Source scrape date: August 2026
 */

import type { GovernanceIntelligence, GovernancePerson, GovernanceShareholder } from "@/lib/intelligence/types";

// ── Shared source builder ────────────────────────────────────────────────────
const realSource = (title: string, url: string, evidence?: string) => ({
  id: `src-${Math.random().toString(36).slice(2, 8)}`,
  type: "company_website" as const,
  title,
  url,
  publishedAt: "2026",
  extractedEvidence: evidence,
});

// ═══════════════════════════════════════════════════════════════════════════
// SGS
// ═══════════════════════════════════════════════════════════════════════════

const SGS_BOARD_SOURCE = "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors";
const SGS_EXEC_SOURCE  = "https://www.sgs.com/en-in/our-company/about-sgs/executive-committee";
const SGS_SH_SOURCE    = "https://www.sgs.com/en-in/investors/governance/significant-shareholders";

export const SGS_GOVERNANCE: GovernanceIntelligence = {
  updatedAt: "2026-08-22",
  boardMembers: [
    {
      id: "sgs-b1", name: "Gilbert Ghostine", role: "Chair of the Board",
      subRole: "Non-executive",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Chair of the Board Gilbert Ghostine"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#gilbert-ghostine",
    },
    {
      id: "sgs-b2", name: "Géraldine Picaud", role: "Board Member / CEO",
      subRole: "Executive",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Géraldine Picaud Chief Executive Officer"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#géraldine-picaud",
    },
    {
      id: "sgs-b3", name: "Sami Atiya", role: "Board Member",
      subRole: "Independent",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Sami Atiya"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#sami-atiya",
    },
    {
      id: "sgs-b4", name: "Phyllis Ka Yan Cheung", role: "Board Member",
      subRole: "Independent",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Phyllis Ka Yan Cheung"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#phyllis-ka-yan-cheung",
    },
    {
      id: "sgs-b5", name: "Ian Gallienne", role: "Board Member",
      subRole: "Non-executive",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Ian Gallienne"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#ian-gallienne",
    },
    {
      id: "sgs-b6", name: "Tobias Hartmann", role: "Board Member",
      subRole: "Independent",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Tobias Hartmann"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#tobias-hartmann",
    },
    {
      id: "sgs-b7", name: "Patrick Kron", role: "Board Member",
      subRole: "Independent",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Patrick Kron"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#patrick-kron",
    },
    {
      id: "sgs-b8", name: "Kory Sorenson", role: "Board Member",
      subRole: "Independent",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Kory Sorenson"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#kory-sorenson",
    },
    {
      id: "sgs-b9", name: "Janet Vergis", role: "Board Member",
      subRole: "Independent",
      source: realSource("SGS Board of Directors", SGS_BOARD_SOURCE, "Board Member Janet Vergis"),
      profileUrl: "https://www.sgs.com/en-in/our-company/about-sgs/board-of-directors#janet-vergis",
    },
  ],
  executives: [
    { id: "sgs-e1", name: "Géraldine Picaud",    role: "Chief Executive Officer",                               source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e2", name: "Marta Vlatchkova",    role: "Chief Financial Officer",                               source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e3", name: "Martin Oesch",         role: "Chief Legal Officer",                                   source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e4", name: "David Plaza",          role: "Chief Information Officer",                             source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e5", name: "James Roberts",        role: "Chief People Officer",                                  source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e6", name: "Teymur Abasov",        role: "Head of Eastern Europe, Middle East & Africa",          source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e7", name: "Steven Du",            role: "Head of Asia Pacific",                                  source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e8", name: "Derick Govender",      role: "Head of North America",                                 source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e9", name: "Damien Rousseau",       role: "Head of Business Assurance",                            source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e10", name: "Rafael Navazo",       role: "Head of Latin America",                                 source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e11", name: "Malcolm Reid",        role: "Head of Europe",                                        source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e12", name: "Egidijus Jokubauskas", role: "Head of Industries & Environment and Natural Resources", source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
    { id: "sgs-e13", name: "Fred Yang",           role: "Head of Connectivity & Products",                       source: realSource("SGS Executive Committee", SGS_EXEC_SOURCE) },
  ],
  shareholders: [
    {
      id: "sgs-sh1", name: "Groupe Bruxelles Lambert (GBL)",
      percentage: 14.34, asOfDate: "31 December 2025",
      source: realSource("SGS Significant Shareholders", SGS_SH_SOURCE, "Groupe Bruxelles Lambert with 14.34%"),
    },
    {
      id: "sgs-sh2", name: "UBS Fund Management (Switzerland) AG",
      percentage: 6.32, asOfDate: "31 December 2025",
      source: realSource("SGS Significant Shareholders", SGS_SH_SOURCE, "UBS Fund Management (Switzerland) AG with 6.32%"),
    },
    {
      id: "sgs-sh3", name: "BlackRock Inc.",
      percentage: 5.21, asOfDate: "31 December 2025",
      source: realSource("SGS Significant Shareholders", SGS_SH_SOURCE, "BlackRock Inc. with 5.21%"),
    },
    {
      id: "sgs-sh4", name: "Swisscanto Fondsleitung AG",
      percentage: 3.01, asOfDate: "31 December 2025",
      source: realSource("SGS Significant Shareholders", SGS_SH_SOURCE, "Swisscanto Fondsleitung AG with 3.01%"),
    },
  ],
  metrics: {
    boardCount: 9,
    executiveCount: 13,
    csuiteCount: 5,
    largestShareholder: "Groupe Bruxelles Lambert (14.34%)",
    ownershipConcentration: 28.88,
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// INTERTEK
// ═══════════════════════════════════════════════════════════════════════════

const ITK_BOARD_SOURCE = "https://www.intertek.com/investors/board/";
const ITK_EXEC_SOURCE  = "https://www.intertek.com/about/executive-committee/";

export const INTERTEK_GOVERNANCE: GovernanceIntelligence = {
  updatedAt: "2026-08-22",
  boardMembers: [
    { id: "itk-b1", name: "Steve Mogford",       role: "Chairman",                              subRole: "Non-executive", source: realSource("Intertek Board", ITK_BOARD_SOURCE, "Steve Mogford Chairman") },
    { id: "itk-b2", name: "Hilde Merete Aasheim", role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b3", name: "Graham Allan",         role: "Senior Independent Non-Executive Director", subRole: "Independent", source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b4", name: "Robin Freestone",      role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b5", name: "Tamara Ingram",        role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b6", name: "Jez Maiden",           role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b7", name: "Kawal Preet",          role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b8", name: "Apurvi Sheth",         role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
    { id: "itk-b9", name: "Jean-Michel Valette",  role: "Non-Executive Director",               subRole: "Independent",   source: realSource("Intertek Board", ITK_BOARD_SOURCE) },
  ],
  executives: [
    { id: "itk-e1",  name: "André Lacroix",    role: "Chief Executive Officer",                                              source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE, "André Lacroix Chief Executive Officer") },
    { id: "itk-e2",  name: "Laura Crespi",     role: "Chief Financial Officer",                                              source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e3",  name: "Bertrand Mallet",  role: "Chief Commercial Officer",                                             source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e4",  name: "Todd Andrews",     role: "Group General Counsel and Head of Risk and Compliance",                source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e5",  name: "Sandeep Das",      role: "CEO Pacific and President Global Softlines and Hardlines",             source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e6",  name: "Colm Deasy",       role: "CEO Asia",                                                            source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e7",  name: "Ayush Dhital",     role: "Executive Vice President, Europe, Middle East and Africa",             source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e8",  name: "John Fowler",      role: "Senior Vice President Minerals and E&P",                              source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e9",  name: "Ian Galloway",     role: "Executive Vice President, World of Energy",                           source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e10", name: "Tony George",      role: "Executive Vice President, Human Resources",                           source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e11", name: "Marie Giannini",   role: "VP Group Corporate Communications and Head of Sustainability",        source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e12", name: "Ajay Kapoor",      role: "Regional Managing Director Indian Ocean",                             source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e13", name: "Ali Knapp",        role: "Vice President People Assurance",                                     source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e14", name: "Saranpal Rai",     role: "President Electrical, Connected World, Transportation Technologies",  source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e15", name: "Katherine Ramsden", role: "VP Group Head of Quality and Safety Assurance",                      source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e16", name: "Mark Thomas",      role: "EVP Assurance, Sustainability, AgriWorld, GTS and Food",              source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
    { id: "itk-e17", name: "Carlos Velasco",   role: "President Latin America and Global Building and Construction",        source: realSource("Intertek Executive Committee", ITK_EXEC_SOURCE) },
  ],
  shareholders: [], // No public shareholder data in provided JSON
  metrics: {
    boardCount: 9,
    executiveCount: 17,
    csuiteCount: 3,
    largestShareholder: "Not disclosed",
    ownershipConcentration: 0,
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// APPLUS+
// ═══════════════════════════════════════════════════════════════════════════

const APL_SOURCE = "https://www.applus.com/global/en/about-us/group-management";
const APL_ORG_SOURCE = "https://theorg.com/org/applus/teams/executive-leadership";

export const APPLUS_GOVERNANCE: GovernanceIntelligence = {
  updatedAt: "2026-08-22",
  boardMembers: [
    { id: "apl-b1", name: "Mike Smith",       role: "Executive Chairman",            subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE, "Mike Smith Executive Chairman") },
    { id: "apl-b2", name: "Richard Bartlett", role: "Chief Executive Officer",       subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE, "Richard Bartlett CEO") },
    { id: "apl-b3", name: "Fernando Ballester", role: "Chief Financial Officer",     subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE, "Fernando Ballester CFO") },
    { id: "apl-b4", name: "José Delfín Pérez",  role: "SVP Human Resources",         subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b5", name: "Anna Diaz",          role: "Chief Compliance Officer",    subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b6", name: "Eva Argilés",        role: "General Counsel",             subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b7", name: "Andrew Malley",      role: "SVP HSSEQ",                  subRole: "Executive",     source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b8", name: "Graham Thompsett",   role: "SVP Performance and Marketing", subRole: "Executive",  source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b9", name: "Fernando Vallejo",   role: "Global CIO / SVP Technology", subRole: "Executive",    source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b10", name: "Cristina Baschwitz García", role: "SVP Corporate Development", subRole: "Executive", source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b11", name: "Leah McGimpsey",    role: "EVP Environmental Services Division", subRole: "Executive", source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b12", name: "Aitor Retes",       role: "CEO of Automotive Division",  subRole: "Executive",    source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b13", name: "Josep-Maria Farran", role: "CEO of IDIADA Division",     subRole: "Executive",    source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b14", name: "Mauricio Úbeda Soriano", role: "EVP Laboratories Division", subRole: "Executive", source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b15", name: "Ildefonso Boto López", role: "EVP Energy & Industry Division", subRole: "Executive", source: realSource("Applus+ Group Management", APL_SOURCE) },
    { id: "apl-b16", name: "Carey Boethel",     role: "CEO of Applus+ in North America", subRole: "Executive", source: realSource("Applus+ Group Management", APL_SOURCE) },
  ],
  executives: [
    { id: "apl-e1",  name: "Richard Bartlett",      role: "Chief Executive Officer",          source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e2",  name: "Mike Smith",             role: "Chairman",                         source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e3",  name: "Daniele Guerci",         role: "Chief Executive Officer – Mediterranean East", source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e4",  name: "Hans-Jürgen Schimpgen",  role: "Vice President",                   source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e5",  name: "Mustapha Kerkouche",     role: "Executive Vice President",         source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e6",  name: "Christian Unger",        role: "Managing Director",                source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e7",  name: "Darren Ghazaleh",        role: "Managing Director",                source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e8",  name: "Alexandre Pereira",      role: "Managing Director",                source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
    { id: "apl-e9",  name: "Niels Lassner",          role: "Managing Director",                source: realSource("Applus+ Executive Leadership", APL_ORG_SOURCE) },
  ],
  shareholders: [], // Applus+ is privately held (TDR Capital + I Squared Capital) — no public shareholding data
  metrics: {
    boardCount: 16,
    executiveCount: 9,
    csuiteCount: 4,
    largestShareholder: "TDR Capital / I Squared Capital (Private)",
    ownershipConcentration: 100,
  },
};

// ── Lookup map ─────────────────────────────────────────────────────────────
export const REAL_GOVERNANCE: Record<string, GovernanceIntelligence> = {
  sgs:      SGS_GOVERNANCE,
  intertek: INTERTEK_GOVERNANCE,
  applus:   APPLUS_GOVERNANCE,
};

/** Returns true when real governance data is available for this competitor. */
export function hasRealGovernance(competitorId: string): boolean {
  return competitorId in REAL_GOVERNANCE;
}
