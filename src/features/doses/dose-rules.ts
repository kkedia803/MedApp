// What a screen offers for a dose. `set_dose_status` in the database enforces the
// same rules; these only decide which buttons to show.

import { todayIn } from '@/features/medicines/date-time';

import type { Dose } from './doses-api';

/** How long after recording it the person can undo. */
export const UNDO_MS = 5 * 60_000;
/** How long before it is due a dose can be recorded. */
export const EARLY_MS = 60 * 60_000;

/** Nobody has recorded it. */
export const isOpen = (status: Dose['status']) => status === 'pending' || status === 'missed';

export const isTooEarly = (dose: Dose, now: number) => dose.scheduledAt - now > EARLY_MS;

/** `own`: your record, for 5 minutes. `correction`: someone else's record of your dose. */
export function undoKind(dose: Dose, viewerId: string, now: number): 'own' | 'correction' | null {
  if (isOpen(dose.status)) return null;
  if (dose.actedBy !== viewerId) return dose.userId === viewerId ? 'correction' : null;
  return dose.actedAt !== null && now - dose.actedAt < UNDO_MS ? 'own' : null;
}

/**
 * One member's scheduled doses for the current day where they are, earliest first. Doses
 * recorded when needed are not part of the day's count.
 */
export function dosesToday(doses: Dose[], userId: string, timeZone: string, now: number): Dose[] {
  const today = todayIn(timeZone, new Date(now));
  return doses
    .filter(
      (dose) =>
        dose.userId === userId && !dose.asNeeded && todayIn(timeZone, new Date(dose.scheduledAt)) === today,
    )
    .sort((a, b) => a.scheduledAt - b.scheduledAt || a.medicine.localeCompare(b.medicine));
}

/** The records of one as-needed medicine for the current day where its owner is, newest first. */
export function takenWhenNeeded(
  doses: Dose[],
  medicineId: string,
  timeZone: string,
  now: number,
): Dose[] {
  const today = todayIn(timeZone, new Date(now));
  return doses
    .filter(
      (dose) =>
        dose.asNeeded &&
        dose.medicineId === medicineId &&
        dose.status === 'taken' &&
        todayIn(timeZone, new Date(dose.scheduledAt)) === today,
    )
    .sort((a, b) => b.scheduledAt - a.scheduledAt);
}

/**
 * When a medicine was last taken, if that was within `withinMs`. Whatever the day, and
 * whether it was then scheduled or taken when needed: it is what a second dose is near to.
 */
export function takenWithin(
  doses: Dose[],
  medicineId: string,
  now: number,
  withinMs: number,
): number | undefined {
  const times = doses
    .filter((dose) => dose.medicineId === medicineId && dose.status === 'taken')
    .map((dose) => dose.actedAt ?? dose.scheduledAt)
    .filter((at) => now - at < withinMs);
  return times.length ? Math.max(...times) : undefined;
}
