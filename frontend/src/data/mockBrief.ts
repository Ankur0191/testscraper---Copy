export type ExecutiveSignalTheme = {
  theme: string;
  implication: string;
  relatedSignalIds: string[];
};

// Strategic themes that group underlying signals and provide the executive implication
export const MOCK_THEMES: ExecutiveSignalTheme[] = [
  {
    theme: "Sustainability",
    implication: "Assurance and reporting capabilities gaining attention",
    relatedSignalIds: ["sig-001", "sig-006", "sig-010"]
  },
  {
    theme: "Product Compliance",
    implication: "Market-access and testing activity increasing",
    relatedSignalIds: ["sig-003", "sig-008"]
  },
  {
    theme: "M&A",
    implication: "Capability expansion through acquisition",
    relatedSignalIds: ["sig-004", "sig-007"]
  },
  {
    theme: "Leadership & Digital",
    implication: "Digital delivery and operations restructuring",
    relatedSignalIds: ["sig-005", "sig-009"]
  }
];
