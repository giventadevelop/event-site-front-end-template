import { useEffect, useMemo, useState } from 'react';
import type { EventDetailsDTO, EventMediaDTO } from '@/types';
import { computeFeaturedEventsFromMedia, MAX_LIVE_EVENTS_HOMEPAGE } from '@/lib/homepage/featuredEvents';
import { isEventLiveNow } from '@/lib/homepage/eventLiveWindow';
import { collectEventIds, excludeFeaturedByIds } from '@/lib/homepage/homepageEventSlots';
import { useEventsData } from './useEventsData';

export interface EventWithFilteredMedia {
  event: EventDetailsDTO;
  media: EventMediaDTO;
}

export const useFilteredEvents = (filterType: 'hero' | 'live' | 'featured', enabled: boolean = true) => {
  const { eventsWithMedia, isLoading, error } = useEventsData(enabled);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (filterType === 'hero') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [filterType]);

  const filteredEvents = useMemo(() => {
    if (isLoading || error) {
      return [];
    }

    const now = new Date(nowMs);

    if (filterType === 'featured') {
      const featured = computeFeaturedEventsFromMedia(eventsWithMedia);
      const liveIds = collectEventIds(
        eventsWithMedia
          .filter(({ event }) => isEventLiveNow(event, now))
          .map(({ event }) => event)
      );
      return excludeFeaturedByIds(featured, liveIds);
    }

    if (filterType === 'live') {
      const results: EventWithFilteredMedia[] = [];
      for (const { event, media } of eventsWithMedia) {
        if (!isEventLiveNow(event, now)) continue;
        const liveMedia =
          media.find((mediaItem) => mediaItem.isLiveEventImage === true) ??
          media.find((mediaItem) => !!mediaItem.fileUrl || !!mediaItem.preSignedUrl) ??
          media[0];
        if (liveMedia) {
          results.push({ event, media: liveMedia });
        }
      }
      return results.slice(0, MAX_LIVE_EVENTS_HOMEPAGE);
    }

    console.log(`=== ${filterType.toUpperCase()} EVENTS FILTERING ===`);
    console.log(`Processing ${eventsWithMedia.length} events with media`);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    console.log(`${filterType} Events - Today's date: ${today.toDateString()} (${today.toISOString()})`);

    const results: EventWithFilteredMedia[] = [];

    for (const { event, media } of eventsWithMedia) {
      console.log(`Processing ${filterType} event ${event.id}: ${event.title} with ${media.length} media items`);
      const filteredMedia = media.filter((mediaItem) => {
        const hasCorrectFlag = mediaItem.isHomePageHeroImage === true;

        console.log(`  Media ${mediaItem.id}: isHomePageHeroImage=${mediaItem.isHomePageHeroImage}, isLiveEventImage=${mediaItem.isLiveEventImage}, hasCorrectFlag=${hasCorrectFlag}`);

        if (!hasCorrectFlag) return false;

        const displayDateValue = mediaItem.startDisplayingFromDate;
        if (!displayDateValue) {
          console.log(`${filterType} Event ${event.id}: Media ${mediaItem.id} has no display date, allowing it`);
          return true;
        }

        try {
          const [year, month, day] = displayDateValue.split('-').map(Number);
          const displayDate = new Date(year, month - 1, day);
          displayDate.setHours(0, 0, 0, 0);
          const shouldShow = displayDate <= today;

          console.log(`${filterType} Event ${event.id}: Media ${mediaItem.id} - Should show: ${shouldShow}`);

          return shouldShow;
        } catch (error) {
          console.warn(`Invalid startDisplayingFromDate for media ${mediaItem.id}:`, displayDateValue);
          return true;
        }
      });

      if (filteredMedia.length > 0) {
        results.push({
          event,
          media: filteredMedia[0],
        });
        console.log(`Found ${filterType} event: ${event.title} with media: ${filteredMedia[0].fileUrl}`);
      }
    }

    console.log(`Found ${results.length} ${filterType} events`);
    return results;
  }, [eventsWithMedia, isLoading, error, filterType, nowMs]);

  return {
    filteredEvents,
    isLoading,
    error,
  };
};
