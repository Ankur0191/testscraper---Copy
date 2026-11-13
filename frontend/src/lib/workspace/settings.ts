export const WORKSPACE_THEMES = [
  { id: "ocean", name: "Ocean", description: "Clear blue accents with a crisp executive canvas.", accent: "#3478D4", accentSoft: "#EAF3FF", preview: ["#F7FAFF", "#3478D4", "#DCEAFF"] },
  { id: "sage", name: "Sage", description: "Calm green accents for a measured operating view.", accent: "#39856C", accentSoft: "#E8F5EF", preview: ["#F7FBF8", "#39856C", "#DDEFE5"] },
  { id: "coral", name: "Coral", description: "Warm terracotta accents for a distinct workspace.", accent: "#C46652", accentSoft: "#FBECE7", preview: ["#FFFAF7", "#C46652", "#F6DFD6"] },
  { id: "violet", name: "Violet", description: "A restrained purple accent on a cool light canvas.", accent: "#7959B6", accentSoft: "#F0EBFA", preview: ["#FAF9FE", "#7959B6", "#E9E1F7"] },
] as const;

export type WorkspaceThemeId = (typeof WORKSPACE_THEMES)[number]["id"];
export type PriorityLevel = "critical" | "high" | "normal" | "low";

export const SERVICE_LINES = [
  { id: "testing_inspection", label: "Testing & inspection" },
  { id: "certification_assurance", label: "Certification & assurance" },
  { id: "calibration_metrology", label: "Calibration & metrology" },
  { id: "auditing_compliance", label: "Auditing & regulatory compliance" },
  { id: "industrial_services", label: "Industrial & asset integrity services" },
  { id: "environment_sustainability", label: "Environmental & sustainability services" },
  { id: "digital_cyber", label: "Digital, software & cybersecurity" },
  { id: "training_advisory", label: "Training & technical advisory" },
] as const;

export const GEOGRAPHIES = [
  { id: "north_america", label: "North America" },
  { id: "latin_america", label: "Latin America" },
  { id: "europe", label: "Europe" },
  { id: "middle_east_africa", label: "Middle East & Africa" },
  { id: "south_asia", label: "South Asia" },
  { id: "east_asia", label: "East Asia" },
  { id: "southeast_asia", label: "Southeast Asia" },
  { id: "oceania", label: "Oceania" },
] as const;

export const PRIORITY_TOPICS = [
  { id: "ma_ownership", label: "M&A & ownership changes", description: "Acquisitions, divestments, investments and ownership transitions." },
  { id: "contracts_client_wins", label: "Contracts & client wins", description: "Major awards, framework agreements, tenders and strategic customers." },
  { id: "financial_performance", label: "Financial performance", description: "Results, revenue, margins, guidance and material disclosures." },
  { id: "facilities_capacity", label: "Facilities & capacity", description: "New laboratories, facilities, plants, equipment and service capacity." },
  { id: "certifications_accreditations", label: "Certifications & accreditations", description: "New capabilities, accreditations, standards and regulatory approvals." },
  { id: "geographic_expansion", label: "Geographic expansion", description: "Market entry, new offices, regional operations and expansion." },
  { id: "leadership_talent", label: "Leadership & talent", description: "Executive changes, specialist hiring and workforce movements." },
  { id: "technology_innovation", label: "Technology & innovation", description: "Digital platforms, AI, automation, software and new technical solutions." },
  { id: "regulatory_esg", label: "Regulatory & ESG developments", description: "Regulation, sustainability commitments, compliance and enforcement." },
] as const;

export type PriorityTopicId = (typeof PRIORITY_TOPICS)[number]["id"];

export type WorkspaceSettings = {
  theme: WorkspaceThemeId;
  serviceLines: string[];
  geographies: string[];
  prioritySettings: Record<PriorityTopicId, PriorityLevel>;
  notifications: {
    inApp: boolean;
    criticalAlerts: boolean;
    highAlerts: boolean;
    weeklyDigest: boolean;
  };
};

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  theme: "ocean",
  serviceLines: SERVICE_LINES.map((item) => item.id),
  geographies: GEOGRAPHIES.map((item) => item.id),
  prioritySettings: {
    ma_ownership: "critical",
    contracts_client_wins: "critical",
    financial_performance: "high",
    facilities_capacity: "high",
    certifications_accreditations: "high",
    geographic_expansion: "high",
    leadership_talent: "normal",
    technology_innovation: "high",
    regulatory_esg: "high",
  },
  notifications: { inApp: true, criticalAlerts: true, highAlerts: true, weeklyDigest: true },
};

export function isWorkspaceTheme(value: unknown): value is WorkspaceThemeId {
  return WORKSPACE_THEMES.some((theme) => theme.id === value);
}

const PRIORITY_LEVELS: PriorityLevel[] = ["critical", "high", "normal", "low"];

export function normalizeWorkspaceSettings(value: unknown): WorkspaceSettings {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const rawPriorities = source.prioritySettings && typeof source.prioritySettings === "object"
    ? source.prioritySettings as Record<string, unknown>
    : {};
  const rawNotifications = source.notifications && typeof source.notifications === "object"
    ? source.notifications as Record<string, unknown>
    : {};
  const allowedServiceLines = new Set<string>(SERVICE_LINES.map((item) => item.id));
  const allowedGeographies = new Set<string>(GEOGRAPHIES.map((item) => item.id));
  const serviceLines = Array.isArray(source.serviceLines)
    ? [...new Set(source.serviceLines.filter((item): item is string => typeof item === "string" && allowedServiceLines.has(item)))]
    : [...DEFAULT_WORKSPACE_SETTINGS.serviceLines];
  const geographies = Array.isArray(source.geographies)
    ? [...new Set(source.geographies.filter((item): item is string => typeof item === "string" && allowedGeographies.has(item)))]
    : [...DEFAULT_WORKSPACE_SETTINGS.geographies];

  const prioritySettings = { ...DEFAULT_WORKSPACE_SETTINGS.prioritySettings };
  for (const topic of PRIORITY_TOPICS) {
    const candidate = rawPriorities[topic.id];
    if (typeof candidate === "string" && PRIORITY_LEVELS.includes(candidate as PriorityLevel)) {
      prioritySettings[topic.id] = candidate as PriorityLevel;
    }
  }

  return {
    theme: isWorkspaceTheme(source.theme) ? source.theme : DEFAULT_WORKSPACE_SETTINGS.theme,
    serviceLines: serviceLines.length ? serviceLines : [...DEFAULT_WORKSPACE_SETTINGS.serviceLines],
    geographies: geographies.length ? geographies : [...DEFAULT_WORKSPACE_SETTINGS.geographies],
    prioritySettings,
    notifications: {
      inApp: typeof rawNotifications.inApp === "boolean" ? rawNotifications.inApp : true,
      criticalAlerts: typeof rawNotifications.criticalAlerts === "boolean" ? rawNotifications.criticalAlerts : true,
      highAlerts: typeof rawNotifications.highAlerts === "boolean" ? rawNotifications.highAlerts : true,
      weeklyDigest: typeof rawNotifications.weeklyDigest === "boolean" ? rawNotifications.weeklyDigest : true,
    },
  };
}

export function applyWorkspaceTheme(theme: WorkspaceThemeId, persist = true) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  if (persist && typeof window !== "undefined") {
    try {
      window.localStorage.setItem("rivalmap:workspace-theme", theme);
    } catch {
      // Keep the theme active for this session when browser storage is unavailable.
    }
  }
}
