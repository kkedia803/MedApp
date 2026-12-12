import type { HistoryDose } from '../history-api';
import { historyDays, statusAt, streaks } from '../history-rules';

const NOW = Date.parse('2030-01-10T12:00:00Z');

function dose(at: string, status: HistoryDose['status'] = 'taken', medicine = 'Tablet') {
  const scheduledAt = Date.parse(at);
  return { id: `${medicine} ${at}`, scheduledAt, status, medicine, doseText: '1 tablet' };
}

/** One dose a day at 08:00 UTC, the last on 9 January. */
const run = (...statuses: HistoryDose['status'][]) =>
  statuses.map((status, index) =>
    dose(`2030-01-${String(10 - statuses.length + index).padStart(2, '0')}T08:00:00Z`, status),
  );

const count = (doses: HistoryDose[]) => streaks(historyDays(doses, 'UTC'), NOW);

it('counts days in a row, and remembers the best run', () => {
  expect(count(run('taken', 'taken', 'taken', 'missed', 'taken', 'taken'))).toEqual({
    current: 2,
    best: 3,
  });
  expect(count(run('taken', 'missed'))).toEqual({ current: 0, best: 1 });
  expect(count([])).toEqual({ current: 0, best: 0 });
});

it('treats a dose still pending after the cutoff as missed', () => {
  const late = dose('2030-01-10T11:30:00Z', 'pending');
  expect(statusAt(late, NOW)).toBe('missed');
  expect(statusAt(late, NOW - 60_000)).toBe('pending');
  expect(count([...run('taken', 'taken'), late])).toEqual({ current: 0, best: 2 });
});

it('neither counts nor ends a run for today’s open doses or a skipped day', () => {
  const today = [dose('2030-01-10T08:00:00Z'), dose('2030-01-10T20:00:00Z', 'pending', 'Drops')];
  expect(count([...run('taken', 'skipped', 'taken'), ...today])).toEqual({ current: 2, best: 2 });
});

it('counts a day with one skipped and one taken, but not with one missed', () => {
  const day = (other: HistoryDose['status']) => [
    dose('2030-01-09T08:00:00Z'),
    dose('2030-01-09T09:00:00Z', other, 'Drops'),
  ];
  expect(count(day('skipped')).current).toBe(1);
  expect(count(day('missed')).current).toBe(0);
});

it('splits days where the member is, newest first, earliest dose first', () => {
  const days = historyDays(
    [
      dose('2030-01-08T20:00:00Z'), // 9 January, 01:30 in Kolkata.
      dose('2030-01-09T03:00:00Z', 'taken', 'Drops'),
      dose('2030-01-08T03:00:00Z'),
    ],
    'Asia/Kolkata',
  );

  expect(days.map((day) => [day.date, day.doses.map((each) => each.medicine)])).toEqual([
    ['2030-01-09', ['Tablet', 'Drops']],
    ['2030-01-08', ['Tablet']],
  ]);
});
