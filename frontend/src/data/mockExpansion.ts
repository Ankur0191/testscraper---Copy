export type ExpansionType =
  | "facility"
  | "office"
  | "market-entry"
  | "service-expansion"
  | "acquisition"
  | "hiring"
  | "contract";

export type ExpansionEvent = {
  id: string;

  companySlug: string;
  companyName: string;

  type: ExpansionType;
  pillar: "geography";

  geography: {
    country: string;
    region: string;
    latitude: number;
    longitude: number;
  };

  title: string;
  summary: string;
  implication?: string;

  businessLine?: string;

  date: string;

  source?: {
    name: string;
    url?: string;
  };
};

export const MOCK_EXPANSION_EVENTS: ExpansionEvent[] = [
  {
    id: "exp-001",
    companySlug: "sgs",
    companyName: "SGS",
    type: "facility",
    pillar: "geography",
    geography: { country: "India", region: "India", latitude: 19.076, longitude: 72.877 },
    title: "New state-of-the-art laboratory",
    summary: "Opened a comprehensive testing lab in Mumbai focused on consumer electronics and connectivity.",
    implication: "Expands Testing capacity in a priority growth market, competing directly for APAC manufacturing contracts.",
    businessLine: "Testing",
    date: "18 Aug 2026",
    source: { name: "Company Announcement" },
  },
  {
    id: "exp-002",
    companySlug: "intertek",
    companyName: "Intertek",
    type: "service-expansion",
    pillar: "geography",
    geography: { country: "UAE", region: "Middle East", latitude: 25.276987, longitude: 55.296249 },
    title: "Expanded ESG assurance services",
    summary: "Launched full-suite corporate sustainability assurance services based in Dubai to serve MENA clients.",
    implication: "First-mover advantage in a region rapidly adopting new regulatory ESG frameworks.",
    businessLine: "Assurance",
    date: "15 Aug 2026",
    source: { name: "Industry Press" },
  },
  {
    id: "exp-003",
    companySlug: "tuv-sud",
    companyName: "TÜV SÜD",
    type: "facility",
    pillar: "geography",
    geography: { country: "Germany", region: "Europe", latitude: 51.165691, longitude: 10.451526 },
    title: "Expanded battery testing facility",
    summary: "Doubled the capacity of its EV battery testing and certification center in Southern Germany.",
    implication: "Cements dominance in European automotive supply chain compliance.",
    businessLine: "Certification",
    date: "12 Aug 2026",
    source: { name: "TÜV SÜD Media Center" },
  },
  {
    id: "exp-004",
    companySlug: "ul-solutions",
    companyName: "UL Solutions",
    type: "market-entry",
    pillar: "geography",
    geography: { country: "Vietnam", region: "APAC", latitude: 14.058324, longitude: 108.277199 },
    title: "New product compliance hub",
    summary: "Established a new hub in Vietnam to capture shifting supply chain manufacturing from China.",
    implication: "Strategic positioning to capture high-growth Southeast Asian export compliance.",
    businessLine: "Certification",
    date: "10 Aug 2026",
  },
  {
    id: "exp-005",
    companySlug: "dekra",
    companyName: "DEKRA",
    type: "facility",
    pillar: "geography",
    geography: { country: "Spain", region: "Europe", latitude: 40.463667, longitude: -3.74922 },
    title: "Connected mobility testing track expansion",
    summary: "Expanded its V2X (Vehicle-to-Everything) testing track in Spain for autonomous driving compliance.",
    implication: "Maintains lead in next-gen automotive safety testing.",
    businessLine: "Testing",
    date: "05 Aug 2026",
    source: { name: "DEKRA Newsroom" },
  },
  {
    id: "exp-006",
    companySlug: "dnv",
    companyName: "DNV",
    type: "contract",
    pillar: "geography",
    geography: { country: "USA", region: "North America", latitude: 37.09024, longitude: -95.712891 },
    title: "Major offshore wind advisory contract",
    summary: "Secured a multi-year technical advisory contract for a major US East Coast wind development.",
    implication: "Strengthens energy transition portfolio in a heavily subsidized North American market.",
    businessLine: "Advisory",
    date: "02 Aug 2026",
  },
  {
    id: "exp-007",
    companySlug: "bureau-veritas",
    companyName: "Bureau Veritas",
    type: "acquisition",
    pillar: "geography",
    geography: { country: "Australia", region: "APAC", latitude: -25.274398, longitude: 133.775136 },
    title: "Acquired regional mining inspection firm",
    summary: "Completed the acquisition of a specialized mining and minerals inspection firm in Western Australia.",
    implication: "Consolidates market share in high-margin commodities inspection.",
    businessLine: "Inspection",
    date: "28 Jul 2026",
  },
  {
    id: "exp-008",
    companySlug: "eurofins",
    companyName: "Eurofins",
    type: "hiring",
    pillar: "geography",
    geography: { country: "USA", region: "North America", latitude: 39.8283, longitude: -98.5795 },
    title: "Biopharma testing hiring surge",
    summary: "Aggressive hiring of over 200 clinical testing scientists across three US laboratories.",
    implication: "Indicates anticipated surge in regional clinical trial volumes.",
    businessLine: "Laboratory",
    date: "25 Jul 2026",
  },
  {
    id: "exp-009",
    companySlug: "applus",
    companyName: "Applus+",
    type: "facility",
    pillar: "geography",
    geography: { country: "Mexico", region: "North America", latitude: 23.634501, longitude: -102.552784 },
    title: "New NDT facility for aerospace",
    summary: "Opened a specialized non-destructive testing facility in Querétaro's aerospace cluster.",
    implication: "Targeted expansion supporting nearshoring trends in North American manufacturing.",
    businessLine: "Testing",
    date: "20 Jul 2026",
  },
  {
    id: "exp-010",
    companySlug: "lrqa",
    companyName: "LRQA",
    type: "service-expansion",
    pillar: "geography",
    geography: { country: "UK", region: "Europe", latitude: 55.378051, longitude: -3.435973 },
    title: "Cybersecurity compliance center",
    summary: "Expanded its Nettitude cybersecurity division with a new compliance center in London.",
    implication: "Pivoting traditional assurance into high-demand digital trust services.",
    businessLine: "Digital",
    date: "18 Jul 2026",
  },
  {
    id: "exp-011",
    companySlug: "tuv-rheinland",
    companyName: "TÜV Rheinland",
    type: "contract",
    pillar: "geography",
    geography: { country: "Saudi Arabia", region: "Middle East", latitude: 23.885942, longitude: 45.079162 },
    title: "Mega-project inspection contract",
    summary: "Awarded a significant vendor inspection contract supporting NEOM infrastructure development.",
    implication: "Major revenue driver locking in long-term Middle East regional presence.",
    businessLine: "Inspection",
    date: "14 Jul 2026",
  },
  {
    id: "exp-012",
    companySlug: "sgs",
    companyName: "SGS",
    type: "acquisition",
    pillar: "geography",
    geography: { country: "Brazil", region: "Latin America", latitude: -14.235004, longitude: -51.92528 },
    title: "Acquired agriculture testing lab",
    summary: "Bought a leading soil and crop testing laboratory network in Brazil.",
    implication: "Deepens penetration in the global agricultural supply chain.",
    businessLine: "Laboratory",
    date: "10 Jul 2026",
  },
];
