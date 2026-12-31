export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { installSignedProxyFetch } = await import('@/lib/proxyWriteSignature');
    const { getApiJwtPass } = await import('@/lib/env');
    installSignedProxyFetch(getApiJwtPass);
  }
}
