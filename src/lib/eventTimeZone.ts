import { formatInTimeZone } from 'date-fns-tz';

const DEFAULT_EVENT_TIMEZONE = 'America/New_York';

/**
 * Short time zone name (EST/EDT, PST, ...) for the event's own zone on its own date.
 * Matches the event details page: `{time} ({abbr})`.
 */
export function timeZoneAbbr(startDate?: string | null, timezone?: string | null): string {
  const tz = (timezone || '').trim() || DEFAULT_EVENT_TIMEZONE;
  try {
    const day = startDate ? new Date(`${String(startDate).slice(0, 10)}T12:00:00Z`) : new Date();
    return formatInTimeZone(Number.isNaN(day.getTime()) ? new Date() : day, tz, 'zzz');
  } catch {
    return 'ET';
  }
}

/** `07:30 PM — 01:00 AM (EST)` — same zone suffix as event details. */
export function formatEventTimeWithZone(
  startTime?: string | null,
  endTime?: string | null,
  startDate?: string | null,
  timezone?: string | null,
  rangeSeparator = ' — ',
): string | null {
  if (!startTime && !endTime) return null;
  const range =
    startTime && endTime ? `${startTime}${rangeSeparator}${endTime}` : startTime || endTime || '';
  if (!range) return null;
  return `${range} (${timeZoneAbbr(startDate, timezone)})`;
}
