import type { Dose } from '@/features/doses/doses-api';
import type { Medicine } from '@/features/medicines/medicines-api';

import { heroFor, undoableByViewer } from '../hero-state';

const dose = (id: string, status: Dose['status'], changes: Partial<Dose> = {}): Dose => ({
  id,
  userId: 'rin',
  scheduledAt: 0,
  status,
  revision: 0,
  actedBy: null,
  actedAt: null,
  medicine: id,
  doseText: '1',
  ...changes,
});
const needed = [{ id: 'pain' } as Medicine];
const none = new Map();

it('puts the earliest pending dose first, else the earliest missed one', () => {
  const today = [dose('a', 'missed'), dose('b', 'taken'), dose('c', 'pending'), dose('d', 'pending')];

  expect(heroFor(today, none, needed, true)).toMatchObject({ kind: 'dose', dose: { id: 'c' } });
  expect(heroFor(today.slice(0, 2), none, needed, true)).toMatchObject({ kind: 'dose', dose: { id: 'a' } });
});

it('leads with the missed one on another person’s card', () => {
  const today = [dose('a', 'missed'), dose('b', 'pending')];

  expect(heroFor(today, none, [], true, true)).toMatchObject({ dose: { id: 'a' } });
  expect(heroFor(today.slice(1), none, [], true, true)).toMatchObject({ dose: { id: 'b' } });
});

it('says when that dose is waiting to be sent', () => {
  const queued = new Map([['a', 'taken' as const]]);

  expect(heroFor([dose('a', 'pending')], queued, [], true)).toMatchObject({ queuedAs: 'taken' });
});

it('then offers what is taken when needed, then says the day is finished', () => {
  expect(heroFor([dose('a', 'taken')], none, needed, true).kind).toBe('as-needed');
  expect(heroFor([dose('a', 'taken')], none, [], true)).toEqual({ kind: 'done', skipped: false });
  expect(heroFor([dose('a', 'taken'), dose('b', 'skipped')], none, [], true)).toEqual({
    kind: 'done',
    skipped: true,
  });
});

it('does not call a day quiet until the medicines are known', () => {
  expect(heroFor([], none, [], true).kind).toBe('quiet');
  expect(heroFor([], none, [], false).kind).toBe('unknown');
});

it('offers to undo only your own latest record, and only for a while', () => {
  const today = [
    dose('earlier', 'taken', { actedBy: 'rin', actedAt: 1_000 }),
    dose('later', 'skipped', { actedBy: 'rin', actedAt: 2_000 }),
    dose('theirs', 'taken', { actedBy: 'ari', actedAt: 3_000 }),
    dose('open', 'pending'),
  ];

  expect(undoableByViewer(today, 'rin', 3_000, 5_000)?.id).toBe('later');
  expect(undoableByViewer(today, 'rin', 9_000, 5_000)).toBeUndefined();
});
