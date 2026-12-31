/**
 * Signs this app's own server-side writes to its proxy routes, so middleware can tell them
 * apart from requests sent by a visitor's browser. No imports: env.ts, middleware (edge) and
 * instrumentation all load this file.
 */
export const PROXY_WRITE_SIGNATURE_HEADER = 'x-proxy-write-signature';

const GUARDED_PREFIXES = ['/api/proxy', '/api/event-medias', '/api/upload', '/api/retail-sample-runs', '/api/retail-day-uploads'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const MAX_AGE_MS = 2 * 60 * 1000;
/** Marks a multipart body, whose bytes are not known until fetch encodes it. */
const UNSIGNED_BODY = '-';

/** Decoded, lowercased path without repeated or trailing slashes. Null when it cannot be trusted. */
export function normalizeRequestPath(pathname: string): string | null {
  let path = pathname;
  for (let pass = 0; pass < 4; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      if (pass === 0) return null;
      break;
    }
    if (decoded === path) break;
    path = decoded;
  }
  path = path.replace(/\\/g, '/').replace(/\/{2,}/g, '/').toLowerCase();
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  return path.length > 1 ? path.replace(/\/$/, '') : path;
}

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}

export function isGuardedPath(normalizedPath: string): boolean {
  return GUARDED_PREFIXES.some((prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`));
}

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hashBody(body: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(body)));
}

function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(`proxy-write:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

function message(method: string, path: string, timestamp: string, bodyHash: string) {
  return encoder.encode([method.toUpperCase(), path, timestamp, bodyHash].join('\n'));
}

/** `body` is null for multipart uploads. */
async function signProxyWrite(secret: string, method: string, path: string, body: string | null): Promise<string> {
  const timestamp = String(Date.now());
  const bodyHash = body === null ? UNSIGNED_BODY : await hashBody(body);
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), message(method, path, timestamp, bodyHash));
  return [timestamp, bodyHash, toHex(mac)].join('.');
}

/** The body is part of the signature, so a captured one cannot be reused to send different data. */
export async function hasValidProxyWriteSignature(req: Request, path: string, secret: string | undefined): Promise<boolean> {
  const header = req.headers.get(PROXY_WRITE_SIGNATURE_HEADER);
  if (!header || !secret) return false;
  const [timestamp, bodyHash, mac] = header.split('.');
  if (!/^\d+$/.test(timestamp ?? '') || !bodyHash || !/^[0-9a-f]{64}$/.test(mac ?? '')) return false;
  if (Math.abs(Date.now() - Number(timestamp)) > MAX_AGE_MS) return false;

  const macBytes = Uint8Array.from(mac.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  const signed = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret, 'verify'),
    macBytes,
    message(req.method, path, timestamp, bodyHash),
  );
  if (!signed) return false;
  if (bodyHash === UNSIGNED_BODY) {
    return (req.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data');
  }
  return (await hashBody(await req.clone().text())) === bodyHash;
}

const INSTALLED = Symbol.for('adwiise.signedProxyFetch');

/** Wraps the server's fetch once so writes to this app's proxy routes carry a signature. */
export function installSignedProxyFetch(getSecret: () => string | undefined): void {
  if (typeof window !== 'undefined') return;
  const current = globalThis.fetch as typeof fetch & { [INSTALLED]?: true };
  if (current[INSTALLED]) return;

  const signedFetch: typeof fetch & { [INSTALLED]?: true } = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const method = init?.method ?? request?.method ?? 'GET';
    if (isSafeMethod(method)) return current(input, init);

    let path: string | null = null;
    try {
      path = normalizeRequestPath(new URL(request ? request.url : String(input)).pathname);
    } catch {
      return current(input, init);
    }
    const secret = getSecret();
    const headers = new Headers(init?.headers ?? request?.headers);
    if (!path || !isGuardedPath(path) || !secret || headers.has(PROXY_WRITE_SIGNATURE_HEADER)) {
      return current(input, init);
    }

    let body: string | null = null;
    if (init?.body == null) {
      const multipart = (headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data');
      body = request?.body ? (multipart ? null : await request.clone().text()) : '';
    } else if (typeof init.body === 'string' || init.body instanceof URLSearchParams) {
      body = String(init.body);
    }
    headers.set(PROXY_WRITE_SIGNATURE_HEADER, await signProxyWrite(secret, method, path, body));
    return current(input, { ...init, headers });
  };
  signedFetch[INSTALLED] = true;
  globalThis.fetch = signedFetch;
}
