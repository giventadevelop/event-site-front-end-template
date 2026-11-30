import { createProxyHandler } from '@/lib/proxyHandler';

// Album list for the public site (portfolio strip). Writes stay on [...slug].ts.
export default createProxyHandler({ backendPath: '/api/gallery-albums', allowedMethods: ['GET'] });
