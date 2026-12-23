// A closed vocabulary keeps slugs, URLs, form values and button text out of telemetry.
const routes: Record<string, string> = {
  "": "Command Center", briefing: "Briefing", "daily-picks": "Daily picks",
  news: "Market updates", competitors: "Competitors", financials: "Financials",
  governance: "Governance", hiring: "Hiring", technology: "Technology",
  marketing: "Marketing", reports: "Reports", canvas: "LEAP strategy",
  team: "Team", settings: "Settings", saved: "Watchlist", onboarding: "Onboarding",
  compare: "Comparison", pinned: "Pinned", pillars: "Intelligence pillars",
  facilities: "Facilities", reviews: "Reviews", acquisitions: "Acquisitions",
};
const tabs = ["overview","hiring","financials","technology","governance","news","opportunities","positioning","recommendations","coverage"];
const details = ["competitors","financials","governance","technology","hiring","news","reports"];
const actions = ["Button", "Navigation", "Link", "External link", "Tab", "Filter", "Submit", "Scroll",
  "Prepare briefing", "Change period", "Set default", "Next story", "Previous story", "Ask RivalMap",
  "Download report", "Watch", "Unwatch", "Edit action", "Save action", "Complete action",
  "Read development", "Explore metric", "Refresh", "Clear filters", "Replay", "Show all", "Save", "Export", "Search", "Toggle live reveal", "Open details", "Change company"];
const screens = new Set(["Other", ...Object.values(routes), ...details.map(key => routes[key]+" detail"),
  ...tabs.map(t => "Competitor · "+t), ...tabs.map(t => "LEAP · "+t)]);

export function screenName(path: string, hash: string) {
  const [, key, slug] = path.split("/");
  const tab = hash.slice(1).toLowerCase();
  if (tabs.includes(tab)) {
    if (key === "competitors" && slug) return "Competitor · " + tab;
    if (key === "canvas") return "LEAP · " + tab;
  }
  if (slug && details.includes(key)) return routes[key] + " detail";
  return Object.hasOwn(routes, key) ? routes[key] : "Other";
}

export function actionName(el: Element) {
  const tag = el.getAttribute("data-activity");
  if (tag && actions.includes(tag)) return tag;
  const hint = el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent?.trim() || "";
  const match = actions.find(a => hint.toLowerCase() === a.toLowerCase());
  if (match) return match;
  if (/^prepare now|force-generate the selected/i.test(hint)) return "Prepare briefing";
  if (/^next briefing story/i.test(hint)) return "Next story";
  if (/^previous briefing story/i.test(hint)) return "Previous story";
  if (/^save the progressive reading|^live reveal/i.test(hint)) return "Toggle live reveal";
  if (/^export\b|^download\b/i.test(hint)) return "Export";
  if (/^save\b|^add to watchlist/i.test(hint)) return "Save";
  if (/^open .* first on this browser|^remove default on this browser/i.test(hint)) return "Set default";
  if (el.matches("[data-rm-nav-href],nav a")) return "Navigation";
  if (el.matches('[role="tab"]')) return "Tab";
  if (el.matches("summary")) return "Open details";
  if (el.matches("a")) return el.getAttribute("target")==="_blank" ? "External link" : "Link";
  return "Button";
}

export type Segment = { id:string; session_id:string; visit_id:string; screen:string; active_ms:number; actions:Record<string,number> };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function parseSegment(input: unknown): Segment | null {
  if (!input || typeof input !== "object") return null;
  const {id, session_id, visit_id, screen, active_ms, actions: counts} = input as Segment;
  if (![id,session_id,visit_id].every(x => typeof x === "string" && uuid.test(x)) ||
      !screens.has(screen) || !Number.isInteger(active_ms) || active_ms < 0 || active_ms > 35000 ||
      !counts || typeof counts !== "object" || Array.isArray(counts) ||
      Object.entries(counts).some(([key,n]) => !actions.includes(key) || !Number.isInteger(n) || n < 1 || n > 500)) return null;
  return {id,session_id,visit_id,screen,active_ms,actions:counts};
}

export function activeDelta(previous:number, now:number, lastInput:number) {
  // Ignore suspended laptop / frozen-tab gaps. Stop counting after one idle minute.
  return now - previous > 35000 ? 0 : Math.max(0, Math.min(now, lastInput + 60000) - previous);
}
