import { getCalendars } from 'expo-localization';

import type { RepeatKind } from './repeat';
import { strings } from '@/i18n';

// Dates are "YYYY-MM-DD" and times "HH:MM": wall-clock values with no time zone.
// A Date is only used to talk to the Android pickers, in the phone's own zone.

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
  return `${day} ${strings().dates.monthsShort[month - 1]} ${year}`;
}

/** "Saturday, 12 December" */
export function formatDay(value: string): string {
  const date = fromDate(value);
  const { days, months } = strings().dates;
  return `${days[(date.getDay() + 6) % 7]}, ${date.getDate()} ${months[date.getMonth()]}`;
}

export function formatTime(value: string, use24Hour = uses24HourClock()): string {
  if (use24Hour) return value;
  const [hours, minutes] = value.split(':').map(Number);
  return strings().dates.clock(hours, pad(minutes));
}

const list = (items: string[]) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${strings().dates.and} ${items.at(-1)}`;

/** How a medicine repeats; left out, on chosen days of the week. */
type Repeat = { repeatKind?: RepeatKind; repeatEvery?: number | null; startDate?: string };

/** "Daily at 8:00 AM and 8:00 PM · Mon, Thu at 1:00 PM" */
export function describeSchedules(
  schedules: { time: string; days: number[] }[],
  use24Hour = uses24HourClock(),
  { repeatKind = 'weekly', repeatEvery, startDate }: Repeat = {},
): string {
  const { schedule, dates } = strings();
  if (repeatKind === 'as_needed') return schedule.asNeeded;
  if (repeatKind !== 'weekly') {
    if (schedules.length === 0) return schedule.noTimes;
    const when =
      repeatKind === 'interval'
        ? schedule.everyDays(repeatEvery ?? 0)
        : schedule.monthlyOn(Number(startDate?.slice(8)));
    return schedule.at(when, list(schedules.map(({ time }) => formatTime(time, use24Hour))));
  }
  const times = new Map<string, string[]>();
  for (const { time, days } of schedules) {
    const when =
      days.length === 0 || days.length === 7
        ? schedule.daily
        : days.map((day) => dates.daysShort[day - 1]).join(', ');
    times.set(when, [...(times.get(when) ?? []), formatTime(time, use24Hour)]);
  }
  if (times.size === 0) return schedule.noTimes;
  return [...times].map(([when, at]) => schedule.at(when, list(at))).join(' · ');
}

/**
 * The short form for a list: "8:00 AM and 8:00 PM" for every day, else
 * "Mon, Thu · 6:00 PM" or "Every 3 days · 2:00 PM".
 */
export function shortSchedule(
  schedules: { time: string; days: number[] }[],
  repeat: Repeat = {},
  use24Hour = uses24HourClock(),
): string {
  const { repeatKind = 'weekly', repeatEvery, startDate } = repeat;
  const { schedule, dates } = strings();
  if (repeatKind === 'as_needed') return schedule.asNeeded;
  if (schedules.length === 0) return schedule.noTimes;
  const at = (times: string[]) => list(times.map((time) => formatTime(time, use24Hour)));
  if (repeatKind !== 'weekly') {
    const when =
      repeatKind === 'interval'
        ? schedule.everyDays(repeatEvery ?? 0)
        : schedule.monthlyOn(Number(startDate?.slice(8)));
    return `${when} · ${at(schedules.map(({ time }) => time))}`;
  }
  const times = new Map<string, string[]>();
  for (const { time, days } of schedules) {
    const when =
      days.length === 0 || days.length === 7
        ? ''
        : days.map((day) => dates.daysShort[day - 1]).join(', ');
    times.set(when, [...(times.get(when) ?? []), time]);
  }
  return [...times].map(([when, each]) => (when ? `${when} · ${at(each)}` : at(each))).join(' · ');
}
