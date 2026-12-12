import { identifierFor, planReminders } from '../plan';
import { snoozeUntil } from '../rules';
import type { ReminderDose } from '../types';

const MINUTE = 60_000;
const now = Date.parse('2030-01-01T08:00:00Z');

const dose = (id: string, minutes: number, changes: Partial<ReminderDose> = {}): ReminderDose => ({
  id,
  scheduledAt: now + minutes * MINUTE,
  status: 'pending',
  revision: 0,
  medicine: 'Morning tablet',
  ...changes,
});

const plan = (input: Partial<Parameters<typeof planReminders>[0]>) =>
  planReminders({
    now,
    userId: 'rin',
    doses: [],
    snoozes: {},
    queued: new Set(),
    scheduled: [],
    presented: [],
    ...input,
  });

const ids = (doseIds: string[]) => doseIds.map(identifierFor);

describe('snoozeUntil', () => {
  it('allows two snoozes of 10 minutes', () => {
    expect(snoozeUntil(now, now, 0)).toBe(now + 10 * MINUTE);
    expect(snoozeUntil(now, now, 1)).toBe(now + 10 * MINUTE);
    expect(snoozeUntil(now, now, 2)).toBeNull();
  });

  it('never reaches 30 minutes after the dose was due', () => {
    expect(snoozeUntil(now + 19 * MINUTE, now, 0)).toBe(now + 29 * MINUTE);
    expect(snoozeUntil(now + 20 * MINUTE, now, 0)).toBeNull();
    expect(snoozeUntil(now + 25 * MINUTE, now, 1)).toBeNull();
  });
});

describe('planReminders', () => {
  it('schedules upcoming pending doses, soonest first', () => {
    const { schedule } = plan({
      doses: [dose('later', 120), dose('soon', 60), dose('past', -5), dose('missed', 90, { status: 'missed' })],
    });

    expect(schedule.map((each) => [each.dose.id, each.fireAt - now, each.canSnooze])).toEqual([
      ['soon', 60 * MINUTE, true],
      ['later', 120 * MINUTE, true],
    ]);
  });

  it('keeps only the soonest up to the cap, and cancels the rest', () => {
    const doses = [dose('c', 30), dose('a', 10), dose('b', 20)];
    const result = plan({ doses, scheduled: ids(['c']), max: 2 });

    expect(result.schedule.map((each) => each.dose.id)).toEqual(['a', 'b']);
    expect(result.cancel).toEqual(ids(['c']));
  });

  it('cancels reminders of recorded, replaced or queued doses, and nothing else', () => {
    const result = plan({
      doses: [dose('kept', 60), dose('tapped', 60)],
      queued: new Set(['tapped']),
      scheduled: [...ids(['recorded', 'kept', 'tapped']), 'something-else'],
    });

    expect(result.cancel).toEqual(ids(['recorded', 'tapped']));
    expect(result.schedule.map((each) => each.dose.id)).toEqual(['kept']);
  });

  it('leaves alone a reminder that is due but may not have been delivered', () => {
    const imminent = dose('imminent', 0, { scheduledAt: now + 2_000 });
    const result = plan({ doses: [dose('late', -3), imminent], scheduled: ids(['late', 'imminent']) });

    expect(result).toEqual({ schedule: [], cancel: [], dismiss: [] });
  });

  it('schedules a snoozed dose at its repeat, without Snooze after the second', () => {
    const { schedule } = plan({
      doses: [dose('once', -1), dose('twice', -1)],
      snoozes: {
        once: { count: 1, until: now + 9 * MINUTE },
        twice: { count: 2, until: now + 9 * MINUTE },
      },
    });

    expect(schedule.map((each) => [each.dose.id, each.fireAt - now, each.canSnooze])).toEqual([
      ['once', 9 * MINUTE, true],
      ['twice', 9 * MINUTE, false],
    ]);
  });

  it('dismisses what is showing for doses that are no longer open', () => {
    const shown = (id: string, kind: 'reminder' | 'snoozed' | 'notice', userId = 'rin') => ({
      identifier: identifierFor(id),
      kind,
      userId,
    });

    const { dismiss } = plan({
      doses: [dose('open', -10), dose('missed', -40, { status: 'missed' })],
      presented: [
        shown('open', 'reminder'),
        shown('missed', 'reminder'),
        shown('recorded', 'reminder'),
        shown('replaced', 'snoozed'),
        shown('refused', 'notice'),
        shown('theirs', 'notice', 'ari'),
        { identifier: 'a-push', kind: null, userId: null },
      ],
    });

    expect(dismiss).toEqual(ids(['recorded', 'replaced', 'theirs']));
  });
});
