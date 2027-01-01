import { safeDestination } from "@/lib/auth/safeDestination";
import { type NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Supabase Auth PKCE callback handler.
 *
 * Exchanges the one-time `code` query param for a session cookie.
 * Supabase redirects here after:
 *   - Email confirmation on signup
 *   - Magic link login
 *   - OAuth provider callback
 *
 * This route MUST be in middleware's public path list (see middleware.ts).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const failed = () => NextResponse.redirect(new URL("/login?error=callback_failed", origin));
  if (!code) return failed();

  try {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return failed();
  } catch {
    return failed();
  }

  return NextResponse.redirect(new URL(safeDestination(searchParams.get("next")), origin));
}
