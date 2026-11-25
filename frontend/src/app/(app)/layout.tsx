import { getTenantContext } from "@/lib/tenant/getTenantContext";
import AppShell from "@/components/layout/AppShell";
import { OrgProvider } from "@/lib/context/OrgContext";

/**
 * App layout — authenticated shell with Sidebar + Topbar.
 *
 * Resolves the tenant (organization) server-side and injects its ID via
 * OrgProvider so all client hooks can read organizationId without
 * re-running auth checks that fail due to RLS / cookie timing.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { tenant, serverUser } = await getTenantContext();

  return (
    <OrgProvider
      organizationId={tenant?.id ?? null}
      userId={serverUser?.id ?? null}
    >
      <AppShell serverUser={serverUser}>
        {children}
      </AppShell>
    </OrgProvider>
  );
}
