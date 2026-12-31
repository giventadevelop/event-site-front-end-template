import type { EventDetailsDTO } from '@/types';
import type { FeaturedEventWithMedia } from '@/lib/homepage/featuredEvents';

export function eventIdKey(id: number | string | null | undefined): string | null {
  if (id == null || id === '') return null;
  return String(id);
}

export function collectEventIds(
  items: Array<{ id?: number | string | null } | { event?: { id?: number | string | null } | null } | null | undefined>
): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (!item) continue;
    const rawId =
      'event' in item && item.event
        ? item.event.id
        : 'id' in item
          ? item.id
          : null;
    const key = eventIdKey(rawId);
    if (key) ids.add(key);
  }
  return ids;
}

export function excludeEventsById<T extends { id?: number | string | null }>(
  items: T[],
  excludedIds: Iterable<string>
): T[] {
  const excluded = excludedIds instanceof Set ? excludedIds : new Set(excludedIds);
  if (excluded.size === 0) return items;
  return items.filter((item) => {
    const key = eventIdKey(item.id);
    return !key || !excluded.has(key);
  });
}

export function excludeFeaturedByIds(
  items: FeaturedEventWithMedia[],
  excludedIds: Iterable<string>
): FeaturedEventWithMedia[] {
  const excluded = excludedIds instanceof Set ? excludedIds : new Set(excludedIds);
  if (excluded.size === 0) return items;
  return items.filter((item) => {
    const key = eventIdKey(item.event.id);
    return !key || !excluded.has(key);
  });
}

/**
 * Homepage listing slots: Live first, else Featured, else Upcoming.
 * Hero is independent and is not passed through this helper.
 */
export function assignHomepageEventSlots(options: {
  liveEvents: Array<Pick<EventDetailsDTO, 'id'> | FeaturedEventWithMedia>;
  featuredEvents: FeaturedEventWithMedia[];
  upcomingEvents: EventDetailsDTO[];
}): {
  liveIds: Set<string>;
  featuredIds: Set<string>;
  featuredEvents: FeaturedEventWithMedia[];
  upcomingEvents: EventDetailsDTO[];
} {
  const liveIds = collectEventIds(options.liveEvents);
  const featuredEvents = excludeFeaturedByIds(options.featuredEvents, liveIds);
  const featuredIds = collectEventIds(featuredEvents);
  const upcomingExcluded = new Set([...liveIds, ...featuredIds]);
  const upcomingEvents = excludeEventsById(options.upcomingEvents, upcomingExcluded);

  return { liveIds, featuredIds, featuredEvents, upcomingEvents };
}
