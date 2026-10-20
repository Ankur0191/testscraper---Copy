export type ServiceArea =
  | "testing"
  | "inspection"
  | "certification"
  | "laboratory"
  | "assurance"
  | "advisory"
  | "digital";

export type PresenceLevel = "strong" | "established" | "limited" | "none";

export type ServiceMixEntry = {
  companySlug: string;
  serviceArea: ServiceArea;
  presence: PresenceLevel;
  geographies?: string[];
  capabilities?: string[];
  relatedPillar: string;
  sourcesCount: number;
};

// Logical mapping for the destination pillar
export const SERVICE_AREA_PILLAR_MAP: Record<ServiceArea, string> = {
  testing: "products",
  inspection: "products",
  certification: "products",
  laboratory: "products",
  assurance: "products",
  advisory: "strategy",
  digital: "technology",
} as const;

export const SERVICE_AREAS: ServiceArea[] = [
  "testing",
  "inspection",
  "certification",
  "laboratory",
  "assurance",
  "advisory",
  "digital",
];

// Helper to create an entry easily
const createEntry = (
  companySlug: string,
  serviceArea: ServiceArea,
  presence: PresenceLevel,
  sourcesCount: number = Math.floor(Math.random() * 5) + 1,
  capabilities: string[] = []
): ServiceMixEntry => ({
  companySlug,
  serviceArea,
  presence,
  relatedPillar: SERVICE_AREA_PILLAR_MAP[serviceArea],
  sourcesCount,
  capabilities,
});

export const MOCK_SERVICE_MIX: ServiceMixEntry[] = [
  // Bureau Veritas (PRIMARY)
  createEntry("bureau-veritas", "testing", "strong", 12, ["Consumer Products", "Commodities"]),
  createEntry("bureau-veritas", "inspection", "strong", 15, ["Building & Infrastructure", "Marine"]),
  createEntry("bureau-veritas", "certification", "strong", 10, ["ISO Standards", "ESG"]),
  createEntry("bureau-veritas", "laboratory", "established", 6, ["Food testing", "Material testing"]),
  createEntry("bureau-veritas", "assurance", "strong", 9, ["Sustainability", "Supply-chain"]),
  createEntry("bureau-veritas", "advisory", "established", 5, ["ESG Advisory", "Risk Management"]),
  createEntry("bureau-veritas", "digital", "established", 4, ["Remote Inspection", "Cybersecurity"]),

  // SGS
  createEntry("sgs", "testing", "strong", 18, ["Connectivity", "Health & Nutrition"]),
  createEntry("sgs", "inspection", "strong", 14, ["Industrial", "Automotive"]),
  createEntry("sgs", "certification", "strong", 11, ["Management Systems", "Product Certification"]),
  createEntry("sgs", "laboratory", "strong", 12, ["Life Sciences", "Environment"]),
  createEntry("sgs", "assurance", "strong", 8, ["Sustainability", "Traceability"]),
  createEntry("sgs", "advisory", "established", 4, ["Quality Advisory"]),
  createEntry("sgs", "digital", "established", 5, ["Data Analytics", "IoT Certification"]),

  // Intertek
  createEntry("intertek", "testing", "strong", 15, ["Consumer Goods", "Electrical"]),
  createEntry("intertek", "inspection", "strong", 12, ["Cargo & Analytical", "Industry"]),
  createEntry("intertek", "certification", "strong", 10, ["Safety", "Quality"]),
  createEntry("intertek", "laboratory", "strong", 9, ["Chemical", "Materials"]),
  createEntry("intertek", "assurance", "established", 6, ["Corporate Sustainability"]),
  createEntry("intertek", "advisory", "established", 4, ["Regulatory Advisory"]),
  createEntry("intertek", "digital", "established", 3, ["Software Testing", "Cyber Assurance"]),

  // TÜV SÜD
  createEntry("tuv-sud", "testing", "established", 8, ["Product Safety", "EMC"]),
  createEntry("tuv-sud", "inspection", "strong", 14, ["Real Estate", "Mobility"]),
  createEntry("tuv-sud", "certification", "strong", 9, ["System Certification", "Functional Safety"]),
  createEntry("tuv-sud", "laboratory", "established", 5, ["Battery Testing", "Medical Devices"]),
  createEntry("tuv-sud", "assurance", "established", 4, ["Supply Chain"]),
  createEntry("tuv-sud", "advisory", "established", 3, ["Technical Advisory"]),
  createEntry("tuv-sud", "digital", "established", 6, ["Cybersecurity", "AI Compliance"]),

  // TÜV Rheinland
  createEntry("tuv-rheinland", "testing", "established", 7, ["Photovoltaics", "Consumer Products"]),
  createEntry("tuv-rheinland", "inspection", "strong", 11, ["Industrial Services", "Rail"]),
  createEntry("tuv-rheinland", "certification", "strong", 10, ["ISO", "Information Security"]),
  createEntry("tuv-rheinland", "laboratory", "established", 4, ["Chemical", "Electrical"]),
  createEntry("tuv-rheinland", "assurance", "limited", 2, ["Quality Assurance"]),
  createEntry("tuv-rheinland", "advisory", "limited", 2, ["Energy Advisory"]),
  createEntry("tuv-rheinland", "digital", "established", 5, ["Data Protection", "IoT"]),

  // DEKRA
  createEntry("dekra", "testing", "established", 6, ["Automotive Components", "Connectivity"]),
  createEntry("dekra", "inspection", "strong", 16, ["Vehicle Inspection", "Industrial"]),
  createEntry("dekra", "certification", "established", 5, ["System Certification"]),
  createEntry("dekra", "laboratory", "established", 4, ["Material Testing"]),
  createEntry("dekra", "assurance", "limited", 2, ["Safety Assurance"]),
  createEntry("dekra", "advisory", "limited", 2, ["Safety Consulting"]),
  createEntry("dekra", "digital", "limited", 2, ["Cybersecurity"]),

  // DNV
  createEntry("dnv", "testing", "limited", 2, ["Materials"]),
  createEntry("dnv", "inspection", "established", 7, ["Maritime", "Energy"]),
  createEntry("dnv", "certification", "strong", 11, ["Management Systems", "Product"]),
  createEntry("dnv", "laboratory", "limited", 1, []),
  createEntry("dnv", "assurance", "strong", 9, ["Supply Chain", "ESG", "Energy"]),
  createEntry("dnv", "advisory", "strong", 8, ["Renewables", "Maritime Strategy"]),
  createEntry("dnv", "digital", "strong", 7, ["Veracity Platform", "Software"]),

  // UL Solutions
  createEntry("ul-solutions", "testing", "strong", 14, ["Safety", "Performance"]),
  createEntry("ul-solutions", "inspection", "established", 4, ["Field Evaluations"]),
  createEntry("ul-solutions", "certification", "strong", 15, ["UL Mark", "Global Market Access"]),
  createEntry("ul-solutions", "laboratory", "strong", 9, ["Fire Safety", "EMC"]),
  createEntry("ul-solutions", "assurance", "limited", 2, []),
  createEntry("ul-solutions", "advisory", "limited", 2, ["Regulatory"]),
  createEntry("ul-solutions", "digital", "established", 6, ["Software Tools", "Cybersecurity"]),

  // Applus+
  createEntry("applus", "testing", "established", 6, ["NDT", "Materials"]),
  createEntry("applus", "inspection", "strong", 14, ["Auto", "Energy & Industry"]),
  createEntry("applus", "certification", "limited", 2, ["Systems"]),
  createEntry("applus", "laboratory", "established", 5, ["Aero/Auto"]),
  createEntry("applus", "assurance", "limited", 1, []),
  createEntry("applus", "advisory", "limited", 1, []),
  createEntry("applus", "digital", "none", 0, []),

  // Eurofins
  createEntry("eurofins", "testing", "strong", 20, ["BioPharma", "Food", "Environment"]),
  createEntry("eurofins", "inspection", "limited", 2, ["Consumer Products"]),
  createEntry("eurofins", "certification", "limited", 1, []),
  createEntry("eurofins", "laboratory", "strong", 25, ["Genomics", "Agroscience"]),
  createEntry("eurofins", "assurance", "none", 0, []),
  createEntry("eurofins", "advisory", "none", 0, []),
  createEntry("eurofins", "digital", "none", 0, []),

  // LRQA
  createEntry("lrqa", "testing", "none", 0, []),
  createEntry("lrqa", "inspection", "established", 6, ["Asset Integrity"]),
  createEntry("lrqa", "certification", "strong", 10, ["ISO", "Food Safety"]),
  createEntry("lrqa", "laboratory", "none", 0, []),
  createEntry("lrqa", "assurance", "strong", 8, ["ESG", "Cybersecurity", "Supply Chain"]),
  createEntry("lrqa", "advisory", "limited", 2, ["Risk"]),
  createEntry("lrqa", "digital", "established", 4, ["Cybersecurity", "Nettitude"]),
];
