import { partOfDay } from '../part-of-day';
import { weekOf } from '../week';

const NOW = Date.parse('2030-01-07T12:00:00Z');
const at = (iso: string, status: 'taken' | 'missed' | 'pending') => ({
  id: iso,
  medicine: 'Sample',
  doseText: '1',
  scheduledAt: Date.parse(iso),
  status,
});

jest.mock('@/features/reminders/dose-api', () => ({}));

it('lists seven days ending today, with how each went', () => {
  const days = weekOf(
    [
      at('2030-01-05T08:00:00Z', 'taken'),
      at('2030-01-06T08:00:00Z', 'taken'),
      at('2030-01-06T20:00:00Z', 'missed'),
      at('2030-01-07T08:00:00Z', 'taken'),
      at('2030-01-07T20:00:00Z', 'pending'),
    ],
    'UTC',
    NOW,
  );

  expect(days.map((day) => [day.date, day.result, day.taken, day.due])).toEqual([
    ['2030-01-01', 'quiet', 0, 0],
    ['2030-01-02', 'quiet', 0, 0],
    ['2030-01-03', 'quiet', 0, 0],
    ['2030-01-04', 'quiet', 0, 0],
    ['2030-01-05', 'done', 1, 1],
    ['2030-01-06', 'missed', 1, 2],
    ['2030-01-07', 'quiet', 1, 2],
  ]);
});

it('uses the member’s own calendar day', () => {
  const days = weekOf([at('2030-01-06T20:00:00Z', 'taken')], 'Asia/Kolkata', NOW);

  expect(days.at(-1)).toMatchObject({ date: '2030-01-07', taken: 1 });
});

it('names the part of a day', () => {
  expect(['08:00', '12:00', '17:00'].map(partOfDay)).toEqual(['Morning', 'Afternoon', 'Night']);
});
