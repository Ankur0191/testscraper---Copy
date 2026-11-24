export const WORKSPACE_THEMES = [
  { id: "executive-light", name: "Executive Light", description: "Premium, calm and presentation-ready.", mode: "light", accent: "#5B46D6", accentSoft: "#EEEAFE", surface: "#FFFFFF", preview: ["#F4F6FB", "#5B46D6", "#E1E6EF"] },
  { id: "midnight", name: "Midnight Intelligence", description: "Focused dark workspace for long research sessions.", mode: "dark", accent: "#A18BFF", accentSoft: "#282143", surface: "#131D30", preview: ["#0A1020", "#A18BFF", "#2A3A52"] },
  { id: "blue-horizon", name: "Blue Horizon", description: "Crisp blue enterprise styling with clear data contrast.", mode: "light", accent: "#1769B2", accentSoft: "#E5F1FC", surface: "#FFFFFF", preview: ["#F0F6FC", "#1769B2", "#D8E4F0"] },
  { id: "editorial", name: "Editorial", description: "Warm, understated and boardroom-friendly.", mode: "light", accent: "#8B6541", accentSoft: "#F3E9DC", surface: "#FFFCF6", preview: ["#F5F1E9", "#8B6541", "#E4DACE"] },
  { id: "intelligence-glass", name: "Intelligence Glass", description: "Soft translucent surfaces with restrained depth.", mode: "glass", accent: "#555BD6", accentSoft: "#E9EAFE", surface: "rgba(255,255,255,.78)", preview: ["#EDF2FB", "#555BD6", "rgba(148,163,184,.34)"] },
  { id: "high-contrast", name: "High Contrast", description: "Strong text, borders and status distinction.", mode: "light", accent: "#003DB8", accentSoft: "#E8F0FF", surface: "#FFFFFF", preview: ["#FFFFFF", "#003DB8", "#98A2B3"] },
  { id: "ocean", name: "Ocean", description: "Clear blue accents with a crisp executive canvas.", mode: "light", accent: "#3478D4", accentSoft: "#EAF3FF", surface: "#FFFFFF", preview: ["#F7FAFF", "#3478D4", "#E2E8F0"] },
  { id: "sage", name: "Sage", description: "Calm green accents for a measured operating view.", mode: "light", accent: "#39856C", accentSoft: "#E8F5EF", surface: "#FFFFFF", preview: ["#F7FBF8", "#39856C", "#E2EBE5"] },
  { id: "coral", name: "Coral", description: "Warm terracotta accents for a distinct workspace.", mode: "light", accent: "#C46652", accentSoft: "#FBECE7", surface: "#FFFFFF", preview: ["#FFFAF7", "#C46652", "#EFE2DC"] },
  { id: "violet", name: "Violet", description: "A restrained purple accent on a cool light canvas.", mode: "light", accent: "#7959B6", accentSoft: "#F0EBFA", surface: "#FFFFFF", preview: ["#FAF9FE", "#7959B6", "#E9E5F0"] },
] as const;

export type WorkspaceThemeId = (typeof WORKSPACE_THEMES)[number]["id"];
export const WORKSPACE_THEME_IDS = WORKSPACE_THEMES.map((theme) => theme.id);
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
  theme: "executive-light",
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

  if (typeof window === "undefined") return;

  if (persist) {
    try {
      window.localStorage.setItem("rivalmap:workspace-theme", theme);

      // Keep the theme in sync with the combined workspace cache so the
      // startup synchronizer cannot restore a stale selection.
      const cacheKey = "rivalmap:workspace-settings-cache";
      const cached = window.localStorage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            window.localStorage.setItem(cacheKey, JSON.stringify({ ...parsed, theme }));
          }
        } catch {
          // Preserve the independent theme preference if the settings cache is malformed.
        }
      }
    } catch {
      // The active theme remains applied for this session if storage is unavailable.
    }
  }

  window.dispatchEvent(new CustomEvent("rivalmap:workspace-theme-change", { detail: theme }));
}
