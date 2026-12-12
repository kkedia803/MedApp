import { getCalendars } from 'expo-localization';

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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

/** Today's date where the medicine's owner is, which may not be where the phone is. */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const part = (type: string) => parts.find((each) => each.type === type)!.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    // A zone this phone does not know.
    return toDate(now);
  }
}

export const uses24HourClock = () => getCalendars()[0]?.uses24hourClock ?? false;

export function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function formatTime(value: string, use24Hour = uses24HourClock()): string {
  if (use24Hour) return value;
  const [hours, minutes] = value.split(':').map(Number);
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'AM' : 'PM'}`;
}

const list = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** "Daily at 8:00 AM and 8:00 PM · Mon, Thu at 1:00 PM" */
export function describeSchedules(
  schedules: { time: string; days: number[] }[],
  use24Hour = uses24HourClock(),
): string {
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
