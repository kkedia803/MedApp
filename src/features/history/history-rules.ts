import { todayIn } from '@/features/medicines/date-time';
import { MISSED_AFTER_MS } from '@/features/reminders/rules';

import type { HistoryDose } from './history-api';

/** One day where the member is, with its doses earliest first. */
export type HistoryDay = { date: string; doses: HistoryDose[] };

/** A dose still pending after the cutoff was missed, whether or not the server has said so. */
export const statusAt = (dose: HistoryDose, now: number): HistoryDose['status'] =>
  dose.status === 'pending' && now >= dose.scheduledAt + MISSED_AFTER_MS ? 'missed' : dose.status;

/** Newest day first. */
export function historyDays(doses: HistoryDose[], timeZone: string): HistoryDay[] {
  const days = new Map<string, HistoryDose[]>();
  const sorted = [...doses].sort(
    (a, b) => b.scheduledAt - a.scheduledAt || b.medicine.localeCompare(a.medicine),
  );
  for (const dose of sorted) {
    const date = todayIn(timeZone, new Date(dose.scheduledAt));
    const day = days.get(date);
    if (day) day.unshift(dose);
    else days.set(date, [dose]);
  }
  return [...days].map(([date, each]) => ({ date, doses: each }));
}

/**
 * Days in a row, counting a day when none of its doses were missed and at least
 * one was taken. A missed dose ends the run. A day with nothing to count (no
 * doses, all skipped, or some still to come) neither adds to it nor ends it.
 * `days` is newest first.
 */
export function streaks(days: HistoryDay[], now: number): { current: number; best: number } {
  let run = 0;
  let best = 0;
  /** The run that reaches today; null until a missed dose ends it. */
  let current: number | null = null;
  for (const day of days) {
    // What was taken when needed says nothing about keeping to a schedule.
    const statuses = day.doses.filter((dose) => !dose.asNeeded).map((dose) => statusAt(dose, now));
    if (statuses.includes('missed')) {
      current ??= run;
      run = 0;
    } else if (!statuses.includes('pending') && statuses.includes('taken')) {
      run += 1;
      best = Math.max(best, run);
    }
  }
  return { current: current ?? run, best };
}
