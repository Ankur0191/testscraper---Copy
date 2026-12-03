/**
 * CompanyLogo — shared RivalMap logo primitive.
 *
 * Source order:
 * 1. A user-supplied logo override (when it is not a Logo.dev URL).
 * 2. Logo.dev domain lookup through the shared same-origin, month-cached route.
 * 3. Logo.dev company-name lookup through the same route.
 * 4. Deterministic initials fallback.
 *
 * Failed sources are skipped independently; one stale logo_url cannot suppress
 * a working domain or name lookup.
 */
"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

function getInitials(name: string): string {
  const clean = name.replace(/[+®™]/g, "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const INITIALS_COLORS = [
  { bg: "#A05AFF", text: "#fff" },
  { bg: "#1BCFB4", text: "#fff" },
  { bg: "#4BCBEB", text: "#fff" },
  { bg: "#9E58FF", text: "#fff" },
  { bg: "#F5A623", text: "#fff" },
  { bg: "#E64A19", text: "#fff" },
  { bg: "#3F51B5", text: "#fff" },
  { bg: "#009688", text: "#fff" },
];

function getColorForName(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return INITIALS_COLORS[Math.abs(hash) % INITIALS_COLORS.length];
}

function logoDevDomainFromUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.hostname.toLowerCase() !== "img.logo.dev") return null;
    const domain = parsed.pathname.split("/").filter(Boolean)[0];
    return domain && /^[a-z0-9.-]+$/i.test(domain) ? domain.toLowerCase() : null;
  } catch {
    return null;
  }
}

function isSupabaseStoredLogo(value?: string | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.hostname.endsWith(".supabase.co") &&
      url.pathname.includes("/storage/v1/object/public/company-logos/");
  } catch {
    return false;
  }
}

function buildStoredLogoUrl(domain: string, name: string): string {
  const params = new URLSearchParams({ domain: domain.trim().toLowerCase(), name: name.trim() });
  return `/api/company-logo/stored?${params.toString()}`;
}

function buildStoredNameUrl(name: string): string {
  const params = new URLSearchParams({ name: name.trim() });
  return `/api/company-logo/stored?${params.toString()}`;
}

function buildCachedLogoUrl(domain: string, name: string): string {
  const params = new URLSearchParams({ domain: domain.trim().toLowerCase(), name: name.trim() });
  return `/api/company-logo?${params.toString()}`;
}

function buildCachedNameUrl(name: string): string {
  const params = new URLSearchParams({ name: name.trim() });
  return `/api/company-logo?${params.toString()}`;
}

export type CompanyLogoProps = {
  name: string;
  domain?: string | null;
  logoUrl?: string | null;
  size?: number;
  className?: string;
  compact?: boolean;
};

function CompanyLogo({
  name,
  domain,
  logoUrl,
  size = 40,
  className,
  compact = false,
}: CompanyLogoProps) {
  const sources = useMemo(() => {
    const result: string[] = [];
    const storedLogoDevDomain = logoDevDomainFromUrl(logoUrl);
    const logoIsSupabaseStorage = isSupabaseStoredLogo(logoUrl);

    // Uploaded/custom logo overrides stay first. Supabase-hosted company logos
    // are served through our authenticated same-origin route so every page uses
    // the exact PNG already downloaded into Storage.
    if (logoUrl && !storedLogoDevDomain && !logoIsSupabaseStorage) {
      const isHttp = /^https?:\/\//i.test(logoUrl);
      const isSameOriginAsset = logoUrl.startsWith("/");
      if (isHttp || isSameOriginAsset) result.push(logoUrl);
    }

    // Supabase's company-logos bucket is public. Try the exact asset URL
    // saved on the competitor row first, avoiding an unnecessary authenticated
    // proxy request and tenant lookup for an already-downloaded PNG.
    if (logoIsSupabaseStorage && logoUrl) result.push(logoUrl);

    const cleanDomain = domain?.trim().toLowerCase();
    if (cleanDomain) result.push(buildStoredLogoUrl(cleanDomain, name));
    else if (name.trim()) result.push(buildStoredNameUrl(name));

    // If the public URL is stale or unavailable, fall back to the authenticated
    // same-origin storage route and then the live Logo.dev lookup.

    const domains = [storedLogoDevDomain, cleanDomain]
      .filter((value): value is string => !!value);
    for (const candidate of domains) result.push(buildCachedLogoUrl(candidate, name));

    if (name.trim()) result.push(buildCachedNameUrl(name));
    return [...new Set(result)];
  }, [domain, logoUrl, name]);

  const sourceKey = sources.join("|");
  const [sourceIndex, setSourceIndex] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setSourceIndex(0);
    setImgLoaded(false);
  }, [sourceKey]);

  const activeSrc = sources[sourceIndex] ?? "";
  const handleError = useCallback(() => {
    setImgLoaded(false);
    setSourceIndex((current) => Math.min(current + 1, sources.length));
  }, [sources.length]);
  const handleLoad = useCallback(() => setImgLoaded(true), []);

  const initials = getInitials(name);
  const color = getColorForName(name);
  const innerPadding = compact ? 2 : Math.max(4, Math.round(size * 0.1));
  const borderRadius = compact ? 6 : Math.max(8, Math.round(size * 0.22));
  const fontSize = compact ? Math.max(8, Math.round(size * 0.38)) : Math.max(10, Math.round(size * 0.38));

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden border",
        "border-gray-200/80 bg-white",
        className
      )}
      style={{
        width: size,
        height: size,
        borderRadius,
        boxShadow: compact ? "none" : "0 1px 4px rgba(0,0,0,0.06), inset 0 0 0 1px rgba(0,0,0,0.04)",
      }}
      title={name}
      aria-label={`${name} logo`}
    >
      <div
        className="absolute inset-0 flex select-none items-center justify-center font-black"
        style={{
          background: color.bg,
          color: color.text,
          fontSize,
          letterSpacing: "0.02em",
          opacity: activeSrc && imgLoaded ? 0 : 1,
        }}
      >
        {initials}
      </div>
      {activeSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={activeSrc}
          src={activeSrc}
          alt={`${name} logo`}
          onError={handleError}
          onLoad={handleLoad}
          draggable={false}
          className="absolute inset-0 h-full w-full object-contain"
          style={{
            padding: innerPadding,
            opacity: imgLoaded ? 1 : 0,
            transition: "opacity 0.15s ease",
          }}
        />
      )}
    </div>
  );
}

export default memo(CompanyLogo);
