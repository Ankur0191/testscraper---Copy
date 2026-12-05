"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, BriefcaseBusiness, CheckCircle2, Copy, Crown, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, Mail, RefreshCw, Shield, UserPlus, Users, X } from "lucide-react";
import { createWorkspaceAccount, getTeamPageData, updateWorkspaceMember } from "./actions";

type Role = "admin" | "member" | "viewer";
type Level = "none" | "read" | "contribute" | "admin";
type Pillar = "financial" | "news" | "governance" | "linkedin" | "pricing" | "expansion" | "reports";
type Access = Record<Pillar, Level>;
type Member = {
  id: string; userId: string; name: string; email: string; avatarUrl: string | null;
  role: "owner" | Role; title: string; pillarAccess: Partial<Access>; joinedAt: string; isCurrentUser: boolean;
};
type Data = { workspaceName: string; members: Member[] };
type CreatedCredentials = { email: string; password: string; fullName: string; title: string; role: Role };
type Draft = { role: Role; title: string; pillarAccess: Access };

const PILLARS: Array<{ code: Pillar; name: string; desc: string }> = [
  { code: "financial", name: "Financial", desc: "Revenue, margins and financial reports" },
  { code: "news", name: "News & M&A", desc: "Press releases, deals and company activity" },
  { code: "governance", name: "Leadership & Governance", desc: "Board, executives and shareholders" },
  { code: "linkedin", name: "Workforce & Hiring", desc: "Jobs, hiring patterns and workforce signals" },
  { code: "pricing", name: "Pricing", desc: "Pricing data and commercial changes" },
  { code: "expansion", name: "Expansion & Strategy", desc: "Geographic moves and strategic activity" },
  { code: "reports", name: "Reports & Analysis", desc: "Generated analysis and work products" },
];
const LEVELS: Array<{ value: Level; label: string }> = [
  { value: "none", label: "No access" }, { value: "read", label: "Read only" },
  { value: "contribute", label: "Create & edit" }, { value: "admin", label: "Full control" },
];
const ROLES: Array<{ value: Role; label: string }> = [
  { value: "admin", label: "Admin" }, { value: "member", label: "Member" }, { value: "viewer", label: "Viewer" },
];
const EMPTY: Access = {
  financial: "none", news: "none", governance: "none", linkedin: "none",
  pricing: "none", expansion: "none", reports: "none",
};

function normalize(access?: Partial<Access>): Access { return { ...EMPTY, ...(access ?? {}) }; }
function dateLabel(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}
function toDrafts(members: Member[]): Record<string, Draft> {
  return Object.fromEntries(members.map((m) => [m.id, {
    role: m.role === "owner" ? "member" : m.role,
    title: m.title || "",
    pillarAccess: normalize(m.pillarAccess),
  }]));
}

function PillarGrid({ value, onChange, disabled = false }: {
  value: Access; onChange: (next: Access) => void; disabled?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {PILLARS.map((p) => (
        <label key={p.code} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/80 px-3 py-2.5">
          <span className="min-w-0">
            <span className="block text-xs font-bold text-gray-800">{p.name}</span>
            <span className="mt-0.5 block truncate text-[10px] text-gray-400">{p.desc}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <select aria-label={p.name + " access"} value={p.code === "pricing" ? "none" : value[p.code]}
              disabled={disabled || p.code === "pricing"}
              onChange={(e) => onChange({ ...value, [p.code]: e.target.value as Level })}
              className="max-w-[142px] rounded-lg border border-gray-200 bg-white px-2 py-2 text-[11px] font-bold text-gray-700 outline-none focus:border-violet-400 disabled:cursor-not-allowed disabled:opacity-60">
              {(p.code === "financial" || p.code === "linkedin"
                ? LEVELS.filter((o) => o.value === "none" || o.value === "read")
                : p.code === "pricing"
                  ? LEVELS.filter((o) => o.value === "none")
                  : LEVELS
              ).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {p.code === "pricing" && <span className="text-[9px] font-semibold text-gray-400">Not connected</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

export default function TeamPage() {
  const [data, setData] = useState<Data | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [accountAccess, setAccountAccess] = useState<Access>({ ...EMPTY });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [credentialReceipt, setCredentialReceipt] = useState<CreatedCredentials | null>(null);
  const [revealReceiptPassword, setRevealReceiptPassword] = useState(false);
  const [credentialsCopied, setCredentialsCopied] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function loadTeam() {
    setLoading(true);
    try {
      const result = await getTeamPageData() as Data;
      setData(result);
      setDrafts(toDrafts(result.members));
    } catch (err) {
      setNotice({ kind: "error", text: err instanceof Error ? err.message : "Team data could not be loaded." });
    } finally { setLoading(false); }
  }
  useEffect(() => { void loadTeam(); }, []);

  async function createAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);
    if (password.length < 12 || password.length > 72) {
      setNotice({ kind: "error", text: "Set a password between 12 and 72 characters." });
      return;
    }
    if (password !== confirmPassword) {
      setNotice({ kind: "error", text: "The passwords do not match." });
      return;
    }

    setSaving(true);
    try {
      const result = await createWorkspaceAccount({
        email,
        fullName,
        title,
        role,
        password,
        pillarAccess: accountAccess,
      });

      setCredentialReceipt({
        email: result.email,
        password,
        fullName: result.fullName,
        title: result.title,
        role: result.role,
      });
      setRevealReceiptPassword(false);
      setCredentialsCopied(false);
      setNotice({
        kind: "success",
        text: "Account created for " + result.email + ". No email was sent. Share the credentials below yourself.",
      });
      setEmail("");
      setFullName("");
      setTitle("");
      setRole("member");
      setPassword("");
      setConfirmPassword("");
      setAccountAccess({ ...EMPTY });
      await loadTeam();
    } catch (err) {
      setNotice({ kind: "error", text: err instanceof Error ? err.message : "The account could not be created." });
    } finally {
      setSaving(false);
    }
  }

  async function copyCredentials() {
    if (!credentialReceipt) return;
    const text = [
      "RivalMap login credentials",
      "Name: " + credentialReceipt.fullName,
      "Designation: " + credentialReceipt.title,
      "Login email: " + credentialReceipt.email,
      "Password: " + credentialReceipt.password,
      "Login: https://demo.rivalmap.ai/login",
    ].join("\\n");
    try {
      await navigator.clipboard.writeText(text);
      setCredentialsCopied(true);
    } catch {
      setNotice({ kind: "error", text: "Clipboard access was blocked. Select and copy the credentials manually." });
    }
  }

  async function saveMember(member: Member) {
    const draft = drafts[member.id]; if (!draft) return;
    setSaving(true); setNotice(null);
    try {
      await updateWorkspaceMember({ memberId: member.id, role: draft.role, title: draft.title, pillarAccess: draft.pillarAccess });
      setNotice({ kind: "success", text: "Access updated for " + member.name + "." });
      await loadTeam();
    } catch (err) {
      setNotice({ kind: "error", text: err instanceof Error ? err.message : "Member access could not be updated." });
    } finally { setSaving(false); }
  }

  if (loading && !data) return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-6 text-sm font-semibold text-gray-500">
        <LoaderCircle className="h-5 w-5 animate-spin text-violet-600" /> Loading workspace members and permissions…
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-7 px-5 py-8 sm:px-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-violet-600">Workspace administration</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-950">Team & access</h1>
          <p className="mt-2 text-sm text-gray-500">{data?.workspaceName ?? "Workspace"} · Create executive accounts and control intelligence access.</p>
        </div>
        <button type="button" onClick={() => void loadTeam()} disabled={loading || saving}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-50">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </header>

      {notice && <div role="status" className={"flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-semibold " + (notice.kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700")}>
        {notice.kind === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <X className="mt-0.5 h-4 w-4 shrink-0" />}<span>{notice.text}</span>
      </div>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-sm font-extrabold text-amber-700"><Crown className="h-4 w-4" /> Owner</div>
          <p className="text-[11px] leading-relaxed text-gray-500">Exclusive workspace ownership and authority to appoint or revoke executives.</p>
        </div>
        <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-sm font-extrabold text-violet-700"><Shield className="h-4 w-4" /> Admin</div>
          <p className="text-[11px] leading-relaxed text-gray-500">Administrative product role. Pillar data access is separately configurable.</p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-sm font-extrabold text-blue-700"><BriefcaseBusiness className="h-4 w-4" /> Executive</div>
          <p className="text-[11px] leading-relaxed text-gray-500">Titles such as CFO, CSO, CIO, CTO, COO, CMO or CRO with tailored pillar access.</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-sm font-extrabold text-gray-600"><Eye className="h-4 w-4" /> Viewer</div>
          <p className="text-[11px] leading-relaxed text-gray-500">Read-only or selected access, based on the permissions you assign.</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-violet-200 bg-white shadow-sm">
        <div className="flex items-center gap-3 border-b border-gray-100 bg-gradient-to-r from-violet-50 to-cyan-50 px-6 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><UserPlus className="h-5 w-5" /></div>
          <div><h2 className="text-base font-extrabold text-gray-900">Create an executive account</h2><p className="mt-0.5 text-xs text-gray-500">Create their login, set their initial password and assign pillar permissions yourself.</p></div>
        </div>
        <form onSubmit={createAccount} className="space-y-5 p-6">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Work email</span>
              <span className="relative block"><Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@company.com" disabled={saving}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
              </span>
            </label>
            <label className="block"><span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Full name</span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Smith" disabled={saving}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
            </label>
            <label className="block"><span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Executive title / designation</span>
              <input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Chief Strategy Officer (CSO)" disabled={saving}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
            </label>
            <label className="block"><span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Application role</span>
              <select value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={saving}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-bold text-gray-800 outline-none focus:border-violet-400 focus:bg-white">
                {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              <span className="mt-1 block text-[10px] text-gray-400">Owner access cannot be delegated.</span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Initial password</span>
              <span className="relative block">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input type={showPassword ? "text" : "password"} required minLength={12} maxLength={72}
                  autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="Set a password (12–72 characters)" disabled={saving}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-10 text-sm font-medium text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Confirm password</span>
              <input type={showPassword ? "text" : "password"} required minLength={12} maxLength={72}
                autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Enter the same password again" disabled={saving}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" />
            </label>
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-violet-600" />
              <div><p className="text-xs font-extrabold text-gray-800">Pillar-by-pillar permissions</p><p className="mt-0.5 text-[11px] text-gray-400">Choose exactly which intelligence areas this account can access.</p></div>
            </div>
            <PillarGrid value={accountAccess} onChange={setAccountAccess} disabled={saving} />
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3">
            <p className="text-[11px] leading-relaxed text-blue-800"><strong>Permission levels:</strong> Read only = view. Create & edit = view, create and edit. Full control = view, create, edit, delete and manage. No access = blocked from that pillar's protected data.</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-5">
            <p className="max-w-xl text-[11px] leading-relaxed text-gray-500">No email is sent. You set the password here, create the account immediately, then copy and share the credentials with the colleague yourself.</p>
            <button type="submit" disabled={saving || !email.trim() || !title.trim() || !password || !confirmPassword}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-extrabold text-white shadow-sm hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Create account
            </button>
          </div>
        </form>
      </section>

      {credentialReceipt && (
        <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/70 px-6 py-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Account created — credentials ready
              </div>
              <p className="mt-1 text-xs text-emerald-700">No email was sent. Share these credentials directly with {credentialReceipt.fullName || "the account holder"}.</p>
            </div>
            <button type="button" onClick={() => setCredentialReceipt(null)}
              className="rounded-lg px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100">Dismiss</button>
          </div>
          <div className="grid gap-4 p-6 md:grid-cols-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">Login email</p>
              <p className="mt-1 break-all rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-semibold text-gray-800">{credentialReceipt.email}</p>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">Password you set</p>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
                <input readOnly type={revealReceiptPassword ? "text" : "password"} value={credentialReceipt.password}
                  className="min-w-0 flex-1 bg-transparent py-1 text-sm font-semibold tracking-wide text-gray-800 outline-none" />
                <button type="button" onClick={() => setRevealReceiptPassword((v) => !v)}
                  aria-label={revealReceiptPassword ? "Hide created password" : "Show created password"}
                  className="rounded-md p-1.5 text-gray-500 hover:bg-gray-200">
                  {revealReceiptPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">Designation & role</p>
              <p className="mt-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-semibold text-gray-800">{credentialReceipt.title} · {credentialReceipt.role}</p>
            </div>
            <div className="flex items-end">
              <button type="button" onClick={() => void copyCredentials()}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 text-sm font-extrabold text-white hover:bg-gray-700">
                <Copy className="h-4 w-4" /> {credentialsCopied ? "Credentials copied" : "Copy credentials"}
              </button>
            </div>
          </div>
          <p className="px-6 pb-5 text-[10px] text-gray-400">Save or copy these now. The password is not stored in RivalMap's team records and this credential card disappears when dismissed or when you leave the page.</p>
        </section>
      )}

      <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-2"><Users className="h-4 w-4 text-violet-600" /><h2 className="text-sm font-extrabold text-gray-900">Active team members</h2></div>
          <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-black text-violet-700">{data?.members.length ?? 0}</span>
        </div>
        {!data?.members.length ? <p className="px-6 py-8 text-center text-sm text-gray-400">No active team members are available.</p> :
          <div className="divide-y divide-gray-100">{data.members.map((member) => {
            const draft = drafts[member.id]; const isOwner = member.role === "owner";
            return <div key={member.id} className="space-y-4 px-6 py-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  {member.avatarUrl ? <img src={member.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> :
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 text-xs font-black text-white">{member.name.split(/\s+/).slice(0,2).map((x) => x[0] ?? "").join("").toUpperCase()}</div>}
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-extrabold text-gray-900">{member.name}</p>
                    {member.isCurrentUser && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-black uppercase text-violet-700">You</span>}
                    {isOwner && <Crown className="h-3.5 w-3.5 text-amber-500" />}</div>
                    <p className="mt-0.5 truncate text-xs text-gray-500">{member.email}</p><p className="mt-1 text-[10px] text-gray-400">Joined {dateLabel(member.joinedAt)}</p></div>
                </div>
                {isOwner ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-[10px] font-extrabold text-amber-700"><Crown className="h-3 w-3" /> Workspace Owner</span> :
                  <span className="rounded-full border border-violet-100 bg-violet-50 px-3 py-1.5 text-[10px] font-extrabold capitalize text-violet-700">{member.role}</span>}
              </div>
              {isOwner ? <p className="rounded-xl border border-amber-100 bg-amber-50/60 px-4 py-3 text-xs text-amber-800">The Owner has full access to every pillar and retains exclusive authority to appoint or revoke executives.</p> :
                draft && <div className="space-y-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label><span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Designation</span>
                      <input value={draft.title} disabled={saving} onChange={(e) => setDrafts((s) => ({ ...s, [member.id]: { ...draft, title: e.target.value } }))}
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-800 outline-none focus:border-violet-400 disabled:opacity-60" /></label>
                    <label><span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Application role</span>
                      <select value={draft.role} disabled={saving} onChange={(e) => setDrafts((s) => ({ ...s, [member.id]: { ...draft, role: e.target.value as Role } }))}
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-bold text-gray-800 outline-none focus:border-violet-400 disabled:opacity-60">
                        {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
                  </div>
                  <PillarGrid value={draft.pillarAccess} disabled={saving} onChange={(pillarAccess) => setDrafts((s) => ({ ...s, [member.id]: { ...draft, pillarAccess } }))} />
                  <div className="flex justify-end"><button type="button" onClick={() => void saveMember(member)} disabled={saving || !draft.title.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-gray-700 disabled:opacity-50">
                    {saving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <BadgeCheck className="h-3.5 w-3.5" />} Save access changes
                  </button></div>
                </div>}
            </div>;
          })}</div>}
      </section>

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-gray-400"><BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Owner-only team administration. Financial and Workforce/Hiring are ingestion-managed and currently read-only. News, Governance, Expansion and Reports have write-capable data policies. Pricing is disabled until a Pricing dataset is connected.
      </p>
    </div>
  );
}
