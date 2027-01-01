// Return a root-relative path only. Check again after URL normalization
// because resolving dot segments can produce a leading double slash.
export function safeDestination(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\") ||
      Array.from(value).some(char => char.charCodeAt(0) < 32)) return "/";
  try {
    const base = "https://workspace.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//")) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
