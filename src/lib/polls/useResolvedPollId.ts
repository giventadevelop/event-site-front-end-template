'use client';

import { useEffect, useState } from 'react';
import { isPollIdParam } from './links';

/**
 * Turns the /polls/[id] route param into a numeric poll id.
 * - "12" -> "12" right away (old id links keep working).
 * - "favorite-dish-2026" -> looks the slug up through the site's tenant-scoped proxy
 *   (GET {proxyBase}/event-polls?slug.equals=...) and returns the poll id.
 * Returns undefined while the lookup runs. When no poll has that slug it returns the raw
 * param, so the page's normal "poll not found" handling applies.
 */
export function useResolvedPollId(
  param: string | string[] | undefined | null,
  options?: { proxyBase?: string },
): string | undefined {
  const raw = Array.isArray(param) ? param[0] : param ?? undefined;
  let value: string | undefined = raw;
  try {
    value = raw ? decodeURIComponent(raw) : undefined;
  } catch {
    value = raw;
  }
  const [resolved, setResolved] = useState<string | undefined>(isPollIdParam(value) ? value : undefined);
  const proxyBase = options?.proxyBase ?? '/api/proxy';

  useEffect(() => {
    if (!value) {
      setResolved(undefined);
      return;
    }
    if (isPollIdParam(value)) {
      setResolved(value);
      return;
    }
    let cancelled = false;
    setResolved(undefined);
    const qs = new URLSearchParams({ 'slug.equals': value.toLowerCase(), size: '1' });
    fetch(`${proxyBase}/event-polls?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((list: unknown) => {
        if (cancelled) return;
        const first = Array.isArray(list) ? (list[0] as { id?: number | string } | undefined) : undefined;
        setResolved(first?.id != null ? String(first.id) : value);
      })
      .catch(() => {
        if (!cancelled) setResolved(value);
      });
    return () => {
      cancelled = true;
    };
  }, [value, proxyBase]);

  return resolved;
}
