"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { completeWorkspaceInvitation } from "@/app/(app)/team/actions";

export default function SetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [checking, setChecking] = useState(true);
  const [validSession, setValidSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!active) return;
        setEmail(user?.email ?? "");
        setValidSession(Boolean(user?.email));
      } catch {
        if (active) setValidSession(false);
      } finally {
        if (active) setChecking(false);
      }
    }
    void checkSession();
    return () => { active = false; };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password.length < 12) {
      setError("Use at least 12 characters for your password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await completeWorkspaceInvitation(password);
      setDone(true);
      window.setTimeout(() => {
        router.replace("/");
        router.refresh();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your account could not be activated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-background)] px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="text-xl font-black tracking-tight text-gray-950">RivalMap</div>
          <h1 className="mt-5 text-xl font-extrabold text-gray-900">Set your password</h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            Finish accepting your workspace invitation by creating a secure password for your account.
          </p>
        </div>

        {checking ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-gray-500">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Verifying your invitation…
          </div>
        ) : done ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <p className="mt-2 text-sm font-extrabold text-emerald-800">Your account is ready</p>
            <p className="mt-1 text-xs text-emerald-700">Your workspace access has been activated. Redirecting…</p>
          </div>
        ) : !validSession ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
            <p className="text-sm font-bold text-amber-900">Invitation link not verified</p>
            <p className="mt-2 text-xs leading-relaxed text-amber-800">
              Open the latest invitation email and follow its secure link. Invitation links expire after seven days.
            </p>
            <Link href="/login" className="mt-4 inline-block text-sm font-bold text-violet-700 hover:underline">Go to sign in</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">Invited email</p>
              <p className="mt-1 break-all text-sm font-bold text-gray-800">{email}</p>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-gray-600">New password</span>
              <span className="relative block">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input type="password" required minLength={12} autoComplete="new-password" value={password}
                  onChange={(event) => setPassword(event.target.value)} disabled={saving}
                  placeholder="At least 12 characters"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-3 text-sm text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-gray-600">Confirm password</span>
              <input type="password" required minLength={12} autoComplete="new-password" value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)} disabled={saving}
                placeholder="Re-enter your password"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
            </label>
            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">{error}</p>}
            <button type="submit" disabled={saving || !password || !confirmPassword}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-violet-700 disabled:opacity-50">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              Create password and activate account
            </button>
          </form>
        )}
        <p className="mt-7 text-center text-[10px] text-gray-400">RivalMap · Secure executive intelligence workspace</p>
      </section>
    </main>
  );
}
