import { type HistoryDose } from '@/features/history/history-api';
import { statusAt } from '@/features/history/history-rules';
import { fromDate, toDate, todayIn } from '@/features/medicines/date-time';

/** How one day went. `quiet` has nothing to show: no doses, or none recorded as taken. */
export type DayResult = 'done' | 'missed' | 'quiet';

export type WeekDay = { date: string; result: DayResult; taken: number; due: number };

/** The seven days ending today where the member is, oldest first. */
export function weekOf(doses: HistoryDose[], timeZone: string, now: number): WeekDay[] {
  const today = fromDate(todayIn(timeZone, new Date(now)));
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today);
    day.setDate(today.getDate() - 6 + index);
    const date = toDate(day);
    const statuses = doses
      .filter((dose) => !dose.asNeeded && todayIn(timeZone, new Date(dose.scheduledAt)) === date)
      .map((dose) => statusAt(dose, now));
    const taken = statuses.filter((status) => status === 'taken').length;
    const result: DayResult = statuses.includes('missed')
      ? 'missed'
      : taken > 0 && !statuses.includes('pending')
        ? 'done'
        : 'quiet';
    return { date, result, taken, due: statuses.length };
  });
}
