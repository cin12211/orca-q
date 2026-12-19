/**
 * The `get_time` tool: the current date and time in the user's time zone,
 * and the date ranges queries ask for ("last month", "past 7 days"). Ranges
 * are calendar dates; `end` is exclusive so `>= start AND < end` is exact.
 */

export const TIME_RANGE_NAMES = [
  'today',
  'yesterday',
  'tomorrow',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'this_quarter',
  'last_quarter',
  'this_year',
  'last_year',
  'last_7_days',
  'last_30_days',
  'last_90_days',
  'last_12_months',
] as const;
export type TimeRangeName = (typeof TIME_RANGE_NAMES)[number];

export interface TimeShift {
  years?: number;
  months?: number;
  weeks?: number;
  days?: number;
  hours?: number;
  minutes?: number;
}

export interface GetTimeInput {
  /** IANA zone; the user's own zone when missing. */
  timeZone?: string;
  /** Date or date-time to work from instead of now. */
  reference?: string;
  /** Ranges to return; a default set when missing. */
  ranges?: TimeRangeName[];
  /** Moves the reference, e.g. `{ months: -3 }` for three months ago. */
  shift?: TimeShift;
}

const DEFAULT_RANGES: TimeRangeName[] = [
  'today',
  'this_week',
  'this_month',
  'last_month',
  'last_7_days',
  'last_30_days',
];

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** A calendar date, kept in UTC so arithmetic ignores the host zone. */
type CalendarDate = Date;

const ymd = (date: CalendarDate) => date.toISOString().slice(0, 10);
const day = (y: number, m: number, d: number): CalendarDate =>
  new Date(Date.UTC(y, m, d));
const addDays = (date: CalendarDate, days: number) =>
  day(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days);

export function resolveTimeZone(timeZone?: string): string {
  const fallback = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  if (!timeZone) return fallback;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format();
    return timeZone;
  } catch {
    throw new Error(
      `Unknown time zone "${timeZone}". Use an IANA name such as Asia/Ho_Chi_Minh.`
    );
  }
}

/** Wall-clock parts of `instant` in `timeZone`. */
function zonedParts(instant: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(instant)
      .map(part => [part.type, part.value])
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month) - 1,
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function utcOffset(instant: Date, timeZone: string) {
  const parts = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const minutes = Math.round((asUtc - instant.getTime()) / 60_000);
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

function applyShift(instant: Date, shift: TimeShift | undefined) {
  if (!shift) return instant;
  const next = new Date(instant.getTime());
  const months = (shift.years ?? 0) * 12 + (shift.months ?? 0);
  if (months) {
    // Clamp to the target month's last day: Mar 31 - 1 month = Feb 28.
    const day = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)
    ).getUTCDate();
    next.setUTCDate(Math.min(day, lastDay));
  }
  const ms =
    ((shift.weeks ?? 0) * 7 + (shift.days ?? 0)) * 86_400_000 +
    (shift.hours ?? 0) * 3_600_000 +
    (shift.minutes ?? 0) * 60_000;
  return new Date(next.getTime() + ms);
}

function buildRange(name: TimeRangeName, today: CalendarDate) {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  // ISO weeks start on Monday.
  const weekStart = addDays(today, -((today.getUTCDay() + 6) % 7));
  const quarter = Math.floor(m / 3) * 3;
  const range = (start: CalendarDate, end: CalendarDate) => ({
    start: ymd(start),
    end: ymd(end),
  });

  switch (name) {
    case 'today':
      return range(today, addDays(today, 1));
    case 'yesterday':
      return range(addDays(today, -1), today);
    case 'tomorrow':
      return range(addDays(today, 1), addDays(today, 2));
    case 'this_week':
      return range(weekStart, addDays(weekStart, 7));
    case 'last_week':
      return range(addDays(weekStart, -7), weekStart);
    case 'this_month':
      return range(day(y, m, 1), day(y, m + 1, 1));
    case 'last_month':
      return range(day(y, m - 1, 1), day(y, m, 1));
    case 'this_quarter':
      return range(day(y, quarter, 1), day(y, quarter + 3, 1));
    case 'last_quarter':
      return range(day(y, quarter - 3, 1), day(y, quarter, 1));
    case 'this_year':
      return range(day(y, 0, 1), day(y + 1, 0, 1));
    case 'last_year':
      return range(day(y - 1, 0, 1), day(y, 0, 1));
    case 'last_7_days':
      return range(addDays(today, -6), addDays(today, 1));
    case 'last_30_days':
      return range(addDays(today, -29), addDays(today, 1));
    case 'last_90_days':
      return range(addDays(today, -89), addDays(today, 1));
    case 'last_12_months':
      return range(day(y, m - 11, 1), day(y, m + 1, 1));
  }
}

function parseReference(reference: string | undefined, now: Date) {
  if (!reference) return now;
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(reference) ? `${reference}T12:00:00Z` : reference
  );
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(
      `Could not read the date "${reference}". Use ISO 8601, e.g. 2026-12-19.`
    );
  }
  return parsed;
}

export function getTimeInfo(input: GetTimeInput, now = new Date()) {
  const timeZone = resolveTimeZone(input.timeZone);
  const instant = applyShift(parseReference(input.reference, now), input.shift);
  const parts = zonedParts(instant, timeZone);
  const today = day(parts.year, parts.month, parts.day);
  const time = [parts.hour, parts.minute, parts.second]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
  const offset = utcOffset(instant, timeZone);
  const jan1 = day(parts.year, 0, 1);

  return {
    timeZone,
    utcOffset: offset,
    isNow: !input.reference && !input.shift,
    dateTime: `${ymd(today)}T${time}${offset}`,
    utc: instant.toISOString(),
    unixSeconds: Math.floor(instant.getTime() / 1000),
    date: ymd(today),
    time,
    dayOfWeek: DAY_NAMES[today.getUTCDay()]!,
    dayOfYear: Math.round((today.getTime() - jan1.getTime()) / 86_400_000) + 1,
    quarter: Math.floor(parts.month / 3) + 1,
    ranges: Object.fromEntries(
      (input.ranges?.length ? input.ranges : DEFAULT_RANGES).map(name => [
        name,
        buildRange(name, today),
      ])
    ),
    note: 'Range ends are exclusive: filter with >= start AND < end.',
  };
}
