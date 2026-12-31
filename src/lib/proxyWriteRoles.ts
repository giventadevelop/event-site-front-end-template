import { clerkClient } from '@clerk/nextjs/server';
import { canAccessGasStationAdminModule } from '@/lib/gasStationAccess';
import { resolveTenantAdminStatus } from '@/lib/resolveTenantAdminStatus';

const CACHE_MS = 60_000;
const roles = new Map<string, { isAdmin: boolean; role: string | null; expires: number }>();

/** Only verified addresses: the lookup falls back to email, and anyone can type an address they do not own. */
async function verifiedEmail(userId: string): Promise<string | undefined> {
  const user = await (await clerkClient()).users.getUser(userId);
  const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
  return primary?.verification?.status === 'verified' ? primary.emailAddress : undefined;
}

async function loadRole(userId: string) {
  const cached = roles.get(userId);
  if (cached && cached.expires > Date.now()) return cached;
  const status = await resolveTenantAdminStatus(userId, await verifiedEmail(userId).catch(() => undefined));
  const entry = { isAdmin: status.isAdmin, role: status.userRole ?? null, expires: Date.now() + CACHE_MS };
  // Remember staff only, so a new role or a passing backend error is not held against anyone.
  if (entry.isAdmin || canAccessGasStationAdminModule(entry.role)) roles.set(userId, entry);
  else roles.delete(userId);
  return entry;
}

/** May this signed-in user send changes through the proxy routes from their browser? */
export async function canWriteThroughProxy(userId: string | null | undefined): Promise<boolean> {
  return userId ? (await loadRole(userId)).isAdmin : false;
}

/** May this signed-in user submit changes (server actions) from this /admin page? */
export async function canSubmitOnAdminPage(userId: string | null | undefined, pathname: string): Promise<boolean> {
  if (!userId) return false;
  const { isAdmin, role } = await loadRole(userId);
  if (isAdmin) return true;
  return /^\/admin\/gas-station(\/|$)/.test(pathname) && canAccessGasStationAdminModule(role);
}
