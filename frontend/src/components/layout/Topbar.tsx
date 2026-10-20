"use client";

import { Search, Bell, HelpCircle, Menu, Building2, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient, SUPABASE_CONFIGURED } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import type { ServerUser } from "@/lib/auth/types";
import { getInitials } from "@/lib/auth/types";

interface TopbarProps {
  toggleSidebar: () => void;
  serverUser?: ServerUser | null;
}

export default function Topbar({ toggleSidebar, serverUser }: TopbarProps) {
  const router = useRouter();
  const displayName = serverUser?.member?.profile.fullName ?? serverUser?.email ?? "–";
  const initials = getInitials(
    serverUser?.member?.profile.fullName ?? null,
    serverUser?.email
  );

  async function handleSignOut() {
    if (!SUPABASE_CONFIGURED) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 lg:px-8 z-10 shrink-0">
      <div className="flex items-center gap-4 flex-1">
        <button
          onClick={toggleSidebar}
          className="p-2 -ml-2 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors"
          aria-label="Toggle sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>
        
        <div className="relative max-w-lg w-full hidden sm:block group">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <Search className="h-[18px] w-[18px] text-gray-400 group-focus-within:text-[var(--color-brand-primary)] transition-colors" />
          </div>
          <input
            type="text"
            className="block w-full pl-10 pr-4 py-2 border-none bg-gray-50/80 hover:bg-gray-100 rounded-lg text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-gray-200 focus:bg-white text-[13px] font-medium transition-all"
            placeholder="Search competitors, intelligence, markets..."
          />
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4 ml-4">
        {/* Company Context */}
        <div className="hidden lg:flex items-center gap-3 px-3 py-1.5 rounded-lg border border-gray-100 hover:border-gray-200 hover:shadow-sm bg-white transition-all cursor-pointer">
          <div className="w-7 h-7 rounded bg-[var(--color-brand-primary)]/10 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-[var(--color-brand-primary)]" />
          </div>
          <div className="flex flex-col pr-1">
            <span className="text-[13px] font-extrabold text-gray-900 leading-none mb-1">
              {serverUser?.member?.organizationId ? "My Organization" : "RivalMap"}
            </span>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide leading-none">
              Workspace
            </span>
          </div>
        </div>

        <div className="h-6 w-px bg-gray-200 hidden sm:block mx-1"></div>

        <button className="p-2 rounded-full text-gray-400 hover:text-gray-900 hover:bg-gray-50 transition-colors">
          <Bell className="w-5 h-5" />
        </button>
        <button className="p-2 rounded-full text-gray-400 hover:text-gray-900 hover:bg-gray-50 transition-colors hidden sm:block">
          <HelpCircle className="w-5 h-5" />
        </button>

        {/* User avatar + sign out */}
        <div className="relative group ml-1">
          <button
            id="topbar-user"
            title={displayName}
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-[var(--color-brand-primary)] to-[var(--color-brand-secondary)] text-white flex items-center justify-center font-bold text-sm ring-2 ring-transparent hover:ring-[var(--color-brand-primary)]/30 transition-all shadow-sm"
          >
            {initials}
          </button>
          {/* Hover dropdown */}
          <div className={cn(
            "absolute right-0 top-10 w-44 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-50",
            "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all duration-150 translate-y-1 group-hover:translate-y-0"
          )}>
            <div className="px-3 py-2 border-b border-gray-50">
              <p className="text-xs font-bold text-gray-900 truncate">{displayName}</p>
              <p className="text-[11px] text-gray-400 capitalize truncate">
                {serverUser?.member?.role ?? "no workspace"}
              </p>
            </div>
            <button
              onClick={handleSignOut}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 font-medium transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
