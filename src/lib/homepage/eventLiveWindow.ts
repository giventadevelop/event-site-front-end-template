import { fromZonedTime } from 'date-fns-tz';
import type { EventDetailsDTO } from '@/types';

const DEFAULT_EVENT_TIMEZONE = 'America/New_York';

type EventLiveFields = Pick<
  EventDetailsDTO,
  'isActive' | 'startDate' | 'endDate' | 'startTime' | 'endTime' | 'timezone'
>;

/**
 * Parse event times stored as `07:30 PM`, `7:30 PM`, `19:30`, or `19:30:00`.
 * Returns `HH:mm` in 24-hour form, or null when the value is missing/invalid.
 */
export function parseEventTimeTo24h(timeValue?: string | null): string | null {
  if (!timeValue) return null;
  const trimmed = timeValue.trim();
  if (!trimmed) return null;

  const twelveHour = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (twelveHour) {
    let hour = parseInt(twelveHour[1], 10);
    const minute = twelveHour[2];
    if (!Number.isFinite(hour) || hour < 1 || hour > 12) return null;
    const meridiem = twelveHour[3].toUpperCase();
    if (meridiem === 'PM' && hour !== 12) hour += 12;
    if (meridiem === 'AM' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${minute}`;
  }

  const twentyFourHour = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (twentyFourHour) {
    const hour = parseInt(twentyFourHour[1], 10);
    const minute = twentyFourHour[2];
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
    return `${String(hour).padStart(2, '0')}:${minute}`;
  }

  return null;
}

function dateOnlyYmd(dateValue?: string | null): string | null {
  if (!dateValue) return null;
  const ymd = String(dateValue).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : null;
}

function eventTimeZone(timezone?: string | null): string {
  const value = timezone?.trim();
  return value || DEFAULT_EVENT_TIMEZONE;
}

/**
 * Convert an event date + time in the event timezone into a UTC instant.
 * Missing start time → start of that calendar day in the event timezone.
 * Missing end time → end of that calendar day in the event timezone.
 */
export function eventInstant(
  dateValue: string | null | undefined,
  timeValue: string | null | undefined,
  timezone: string | null | undefined,
  bound: 'start' | 'end'
): Date | null {
  const ymd = dateOnlyYmd(dateValue);
  if (!ymd) return null;

  const parsedTime = parseEventTimeTo24h(timeValue);
  const time = parsedTime ?? (bound === 'start' ? '00:00' : '23:59');
  const seconds = parsedTime ? '00' : bound === 'end' ? '59' : '00';
  const tz = eventTimeZone(timezone);

  try {
    const instant = fromZonedTime(`${ymd}T${time}:${seconds}`, tz);
    return Number.isNaN(instant.getTime()) ? null : instant;
  } catch {
    return null;
  }
}

/**
 * Live iff the event is active and now is inside [start, end] in the event timezone.
 * Browser timezone is ignored; `now` is an instant.
 */
export function isEventLiveNow(event: EventLiveFields, now: Date = new Date()): boolean {
  if (event.isActive === false) return false;

  const start = eventInstant(event.startDate, event.startTime, event.timezone, 'start');
  if (!start) return false;

  const end =
    eventInstant(event.endDate || event.startDate, event.endTime, event.timezone, 'end') ?? start;

  const nowMs = now.getTime();
  return start.getTime() <= nowMs && end.getTime() >= nowMs;
}
