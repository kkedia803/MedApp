import { formatDay, timeIn } from '@/features/medicines/date-time';

import { dosesToday, isTooEarly, undoKind } from '../dose-rules';
import type { Dose } from '../doses-api';

jest.mock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));

const MINUTE = 60_000;
const now = Date.parse('2030-03-09T20:00:00Z');

const dose = (changes: Partial<Dose> = {}): Dose => ({
  id: 'one',
  userId: 'rin',
  scheduledAt: now,
  status: 'pending',
  revision: 0,
  actedBy: null,
  actedAt: null,
  medicine: 'Morning tablet',
  doseText: '1 tablet',
  ...changes,
});

it("takes a member's day from their own zone, not the phone's", () => {
  const doses = [
    dose({ id: 'before', scheduledAt: Date.parse('2030-03-09T18:29:00Z') }),
    dose({ id: 'midnight', scheduledAt: Date.parse('2030-03-09T18:30:00Z') }),
    dose({ id: 'other', userId: 'ari', scheduledAt: now }),
  ];
  const ids = (zone: string) => dosesToday(doses, 'rin', zone, now).map((each) => each.id);

  // In Kolkata it is already 10 March.
  expect(ids('Asia/Kolkata')).toEqual(['midnight']);
  expect(ids('UTC')).toEqual(['before', 'midnight']);
});

it('writes clock times and dates', () => {
  expect(timeIn('Asia/Kolkata', Date.parse('2030-03-09T18:30:00Z'))).toBe('00:00');
  expect(timeIn('America/New_York', now)).toBe('15:00');
  expect(formatDay('2030-03-09')).toBe('Saturday, 9 March');
});

it('allows recording from an hour before', () => {
  expect(isTooEarly(dose({ scheduledAt: now + 60 * MINUTE }), now)).toBe(false);
  expect(isTooEarly(dose({ scheduledAt: now + 60 * MINUTE + 1 }), now)).toBe(true);
});

it('offers undo for your own record for 5 minutes, and to correct others about you', () => {
  const taken = (actedBy: string | null, minutesAgo: number, userId = 'rin') =>
    undoKind(
      dose({ status: 'taken', userId, actedBy, actedAt: now - minutesAgo * MINUTE }),
      'rin',
      now,
    );

  expect(taken('rin', 4)).toBe('own');
  expect(taken('rin', 5)).toBeNull();
  expect(taken('ari', 500)).toBe('correction');
  expect(taken(null, 500)).toBe('correction');
  expect(taken('rin', 1, 'ari')).toBe('own');
  expect(taken('ari', 1, 'ari')).toBeNull();
  expect(undoKind(dose(), 'rin', now)).toBeNull();
});
