import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getApiJwtPass } from '@/lib/env';
import { hasValidProxyWriteSignature, isGuardedPath, isSafeMethod, normalizeRequestPath } from '@/lib/proxyWriteSignature';

/** Forms and checkouts a visitor's browser submits directly. POST to exactly these paths only. */
const VISITOR_POST_PATHS = new Set([
  '/api/proxy/contact-form-email',
  '/api/proxy/contact-form-email/send-html',
  '/api/proxy/event-attendees',
  '/api/proxy/event-attendee-guests',
  '/api/proxy/event-attendee-attachments/upload',
  '/api/proxy/payments/initialize',
  '/api/proxy/payments/zelle/manual',
]);

/**
 * The proxy routes call the backend with this app's service login, so an unchecked write there is a
 * write by anyone. Returns a 403 to send back, or null when the request may continue.
 */
export async function refuseUnauthorizedProxyWrite(
  req: NextRequest,
  isAllowedUser?: (path: string) => Promise<boolean>,
): Promise<NextResponse | null> {
  if (isSafeMethod(req.method)) return null;
  const path = normalizeRequestPath(req.nextUrl.pathname);
  if (path && !isGuardedPath(path)) return null;

  if (path) {
    if (req.method === 'POST' && VISITOR_POST_PATHS.has(req.nextUrl.pathname.replace(/\/$/, ''))) return null;
    if (await hasValidProxyWriteSignature(req, path, getApiJwtPass())) return null;
    if (await isAllowedUser?.(path)) return null;
  }
  console.warn('[proxyWriteGuard] refused', req.method, req.nextUrl.pathname);
  return NextResponse.json({ error: 'You do not have permission to make this change.' }, { status: 403 });
}
