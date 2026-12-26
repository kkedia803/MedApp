import { getCalendars } from 'expo-localization';

import type { RepeatKind } from './repeat';

// Dates are "YYYY-MM-DD" and times "HH:MM": wall-clock values with no time zone.
// A Date is only used to talk to the Android pickers, in the phone's own zone.

export const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const pad = (value: number) => String(value).padStart(2, '0');

export const toDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const toTime = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function fromDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  // Midday, so that a clock change cannot move it to another day.
  return new Date(year, month - 1, day, 12);
}

export function fromTime(value: string): Date {
  const [hours, minutes] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

// Making one is slow on Android, and history asks for a date for every dose.
const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** Today's date where the medicine's owner is, which may not be where the phone is. */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    let format = dateFormats.get(timeZone);
    if (!format) {
      format = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      dateFormats.set(timeZone, format);
    }
    const parts = format.formatToParts(now);
    const part = (type: string) => parts.find((each) => each.type === type)!.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    // A zone this phone does not know.
    return toDate(now);
  }
}

/** The "HH:MM" that clocks show at `at` in a zone; the phone's if it does not know it. */
export function timeIn(timeZone: string, at: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(at));
    const part = (type: string) => Number(parts.find((each) => each.type === type)!.value);
    // Some engines write midnight as 24:00.
    return `${pad(part('hour') % 24)}:${pad(part('minute'))}`;
  } catch {
    return toTime(new Date(at));
  }
}

export const uses24HourClock = () => getCalendars()[0]?.uses24hourClock ?? false;

export function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1].slice(0, 3)} ${year}`;
}

/** "Saturday, 12 December" */
export function formatDay(value: string): string {
  const date = fromDate(value);
  return `${DAY_NAMES[(date.getDay() + 6) % 7]}, ${date.getDate()} ${MONTH_NAMES[date.getMonth()]}`;
}

export function formatTime(value: string, use24Hour = uses24HourClock()): string {
  if (use24Hour) return value;
  const [hours, minutes] = value.split(':').map(Number);
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'AM' : 'PM'}`;
}

const list = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** How a medicine repeats; left out, on chosen days of the week. */
type Repeat = { repeatKind?: RepeatKind; repeatEvery?: number | null; startDate?: string };

/** "Daily at 8:00 AM and 8:00 PM · Mon, Thu at 1:00 PM" */
export function describeSchedules(
  schedules: { time: string; days: number[] }[],
  use24Hour = uses24HourClock(),
  { repeatKind = 'weekly', repeatEvery, startDate }: Repeat = {},
): string {
  if (repeatKind === 'as_needed') return 'Only when needed';
  if (repeatKind !== 'weekly') {
    if (schedules.length === 0) return 'No times set';
    const when =
      repeatKind === 'interval'
        ? `Every ${repeatEvery} days`
        : `Monthly on day ${Number(startDate?.slice(8))}`;
    return `${when} at ${list(schedules.map(({ time }) => formatTime(time, use24Hour)))}`;
  }
  const times = new Map<string, string[]>();
  for (const { time, days } of schedules) {
    const when =
      days.length === 0 || days.length === 7
        ? 'Daily'
        : days.map((day) => DAY_NAMES[day - 1].slice(0, 3)).join(', ');
    times.set(when, [...(times.get(when) ?? []), formatTime(time, use24Hour)]);
  }
  if (times.size === 0) return 'No times set';
  return [...times].map(([when, at]) => `${when} at ${list(at)}`).join(' · ');
}
