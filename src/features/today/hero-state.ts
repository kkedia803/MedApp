// What the middle of a person's day says. Pure, so it can be tested.

import type { Dose } from '@/features/doses/doses-api';
import type { Medicine } from '@/features/medicines/medicines-api';
import type { MarkStatus } from '@/features/reminders/dose-api';

export type Hero =
  | { kind: 'dose'; dose: Dose; queuedAs?: MarkStatus }
  | { kind: 'as-needed'; medicine: Medicine }
  /** Everything due today is recorded. */
  | { kind: 'done'; skipped: boolean }
  | { kind: 'quiet' }
  /** Nothing scheduled, but the medicines are not known: one may be taken when needed. */
  | { kind: 'unknown' };

/**
 * `today` is the person's scheduled doses for today, earliest first. The earliest
 * pending one leads, else the earliest missed one. On another person's card a missed
 * one leads instead (`missedFirst`): it is why Family sent you there.
 */
export function heroFor(
  today: Dose[],
  queued: ReadonlyMap<string, MarkStatus>,
  asNeeded: Medicine[],
  medicinesKnown: boolean,
  missedFirst = false,
): Hero {
  const pending = today.find((each) => each.status === 'pending');
  const missed = today.find((each) => each.status === 'missed');
  const dose = missedFirst ? (missed ?? pending) : (pending ?? missed);
  if (dose) return { kind: 'dose', dose, queuedAs: queued.get(dose.id) };
  if (asNeeded.length > 0) return { kind: 'as-needed', medicine: asNeeded[0] };
  if (today.length > 0) return { kind: 'done', skipped: today.some((each) => each.status === 'skipped') };
  return { kind: medicinesKnown ? 'quiet' : 'unknown' };
}

/** The viewer's latest record that can still be undone, for the link under the hero. */
export function undoableByViewer(
  today: Dose[],
  viewerId: string,
  now: number,
  undoMs: number,
): Dose | undefined {
  return today
    .filter(
      (dose) =>
        (dose.status === 'taken' || dose.status === 'skipped') &&
        dose.actedBy === viewerId &&
        dose.actedAt !== null &&
        now - dose.actedAt < undoMs,
    )
    .sort((a, b) => b.actedAt! - a.actedAt!)[0];
}
