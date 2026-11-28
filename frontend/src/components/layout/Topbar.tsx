"use client";

import { useEffect, useState } from "react";
import { HelpCircle, Menu, Building2, LogOut, ArrowUpRight } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ServerUser } from "@/lib/auth/types";
import { getInitials } from "@/lib/auth/types";
import { NotificationBell } from "@/components/notifications/NotificationCenter";
import WorkspaceThemeSwitcher from "./WorkspaceThemeSwitcher";
import CompanyLogo from "@/components/ui/CompanyLogo";
import { useOrgContext } from "@/lib/context/OrgContext";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";

const QUICK_LINKS = [
  { label: "Executive briefing", href: "/", keywords: "signals intelligence overview brief" },
  { label: "Competitors & market landscape", href: "/competitors", keywords: "companies competition market map" },
  { label: "Market developments", href: "/news", keywords: "news contracts acquisitions partnerships launches" },
  { label: "Leadership & governance", href: "/governance", keywords: "board executives shareholders" },
  { label: "Financial intelligence", href: "/financials", keywords: "revenue finance results disclosures" },
  { label: "Talent & workforce", href: "/hiring", keywords: "jobs recruitment linkedin talent" },
  { label: "Digital & technology", href: "/technology", keywords: "technology software digital innovation" },
  { label: "LEAP Strategy Intelligence", href: "/canvas", keywords: "bureau veritas strategy leap competitor signals" },
  { label: "Workspace settings", href: "/settings", keywords: "theme priorities monitoring alerts" },
  { label: "Team & permissions", href: "/team", keywords: "workspace users members roles access" },
];

interface TopbarProps {
  toggleSidebar: () => void;
  serverUser?: ServerUser | null;
}

export default function Topbar({ toggleSidebar, serverUser }: TopbarProps) {
  const router = useRouter();
  const { organizationId } = useOrgContext();
  const [primaryCompany, setPrimaryCompany] = useState<{
    name: string;
    domain: string | null;
    logo_url: string | null;
  } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const displayName = serverUser?.member?.profile.fullName ?? serverUser?.email ?? "–";
  const initials = getInitials(
    serverUser?.member?.profile.fullName ?? null,
    serverUser?.email
  );

  useEffect(() => {
    let cancelled = false;

    async function loadPrimaryCompany() {
      if (!organizationId || !SUPABASE_CONFIGURED) {
        setPrimaryCompany(null);
        return;
      }

      try {
        const supabase = createClient() as any;
        const { data, error } = await supabase
          .from("competitors")
          .select("name,domain,logo_url")
          .eq("organization_id", organizationId)
          .eq("is_primary", true)
          .maybeSingle();

        if (!cancelled && !error && data?.name) {
          setPrimaryCompany({
            name: data.name,
            domain: data.domain ?? null,
            logo_url: data.logo_url ?? null,
          });
        }
      } catch {
        // Keep the product wordmark available if workspace context cannot load.
      }
    }

    void loadPrimaryCompany();
    return () => { cancelled = true; };
  }, [organizationId]);

  async function handleSignOut() {
    if (!SUPABASE_CONFIGURED) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="rivalmap-chrome relative z-30 flex h-16 shrink-0 items-center justify-between border-b border-[#263B54] bg-[#0F1D32] px-4 text-slate-100 shadow-sm lg:px-7">
      <div className="flex min-w-0 items-center gap-4">
        <button
          onClick={toggleSidebar}
          className="-ml-2 rounded-lg p-2 text-slate-300 transition-colors hover:bg-[#1A2E48] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          aria-label="Toggle sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="rivalmap-chrome flex min-w-0 items-center gap-2 sm:gap-2.5">
          <span className="whitespace-nowrap text-[16px] font-extrabold tracking-[-0.025em] text-white sm:text-[17px]">RivalMap</span>
          {primaryCompany && (
            <>
              <span className="text-[13px] font-semibold text-slate-300 sm:text-[14px]">of</span>
              <span className="max-w-[min(34vw,260px)] truncate whitespace-nowrap text-[15px] font-bold tracking-[-0.015em] text-white sm:text-[16px]">
                {primaryCompany.name}
              </span>
              <CompanyLogo
                name={primaryCompany.name}
                domain={primaryCompany.domain}
                logoUrl={primaryCompany.logo_url}
                size={36}
                className="ml-0.5 border border-white/20"
              />
            </>
          )}
        </div>
      </div>

      <div className="ml-3 flex shrink-0 items-center gap-1.5 sm:gap-3">
        <button
          type="button"
          title="Open workspace team and membership"
          onClick={() => router.push("/team")}
          className="hidden items-center gap-2.5 rounded-lg border border-[#334962] bg-[#14263D] px-3 py-1.5 text-left transition hover:border-[#536A84] hover:bg-[#1A2E48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 lg:flex"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/10 text-blue-100">
            <Building2 className="h-4 w-4" />
          </span>
          <span className="flex flex-col pr-1">
            <span className="mb-1 text-[13px] font-extrabold leading-none text-white">
              {serverUser?.member?.organizationId ? "My Organization" : "RivalMap"}
            </span>
            <span className="text-[10px] font-bold uppercase leading-none tracking-wide text-slate-300">
              Workspace · Manage team
            </span>
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
        </button>

        <div className="mx-1 hidden h-6 w-px bg-[#334962] sm:block" />
        <WorkspaceThemeSwitcher />
        <NotificationBell />

        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setHelpOpen((open) => !open)}
            aria-label="Open help and navigation menu"
            aria-expanded={helpOpen}
            className="rounded-full p-2 text-slate-300 transition-colors hover:bg-[#1A2E48] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            <HelpCircle className="h-5 w-5" />
          </button>
          {helpOpen && (
            <div className="absolute right-0 top-11 z-[100] w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-2 text-slate-800 shadow-xl">
              <div className="border-b border-slate-100 px-4 pb-2 pt-1">
                <p className="text-[12px] font-extrabold text-slate-900">RivalMap quick guide</p>
                <p className="mt-0.5 text-[10px] leading-4 text-slate-500">Jump straight to a research workspace.</p>
              </div>
              {QUICK_LINKS.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => { setHelpOpen(false); router.push(item.href); }}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {item.label}<ArrowUpRight className="h-3 w-3 text-slate-400" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          className="relative ml-1"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setProfileOpen(false);
          }}
        >
          <button
            id="topbar-user"
            type="button"
            title={displayName}
            aria-label="Open account menu"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((open) => !open)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8EEF6] text-[12px] font-black text-[#0F1D32] shadow-sm ring-2 ring-transparent transition hover:ring-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            {initials}
          </button>
          <div className={[
            "absolute right-0 top-10 z-50 w-48 rounded-xl border border-slate-200 bg-white py-1 text-slate-800 shadow-lg transition-all duration-150",
            profileOpen ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0",
          ].join(" ")}>
            <div className="border-b border-slate-100 px-3 py-2">
              <p className="truncate text-xs font-bold text-slate-900">{displayName}</p>
              <p className="truncate text-[11px] capitalize text-slate-400">{serverUser?.member?.role ?? "no workspace"}</p>
            </div>
            <button
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
