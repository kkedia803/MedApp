import { snoozeUntil } from './rules';
import type { NotificationKind, ReminderDose, Snooze } from './types';

/**
 * Reminders kept on the device, soonest first. Android allows an app 500 alarms;
 * the rest of the week is added as these fire and the app syncs again.
 */
export const MAX_REMINDERS = 100;
/** A reminder this close is left alone: replacing it could lose it. */
export const IMMINENT_MS = 5_000;

const PREFIX = 'dose-';
/** One notification per dose: a repeat or a message about it replaces the reminder. */
export const identifierFor = (doseId: string) => `${PREFIX}${doseId}`;
export const doseIdOf = (identifier: string) =>
  identifier.startsWith(PREFIX) ? identifier.slice(PREFIX.length) : null;

export type Planned = {
  dose: ReminderDose;
  fireAt: number;
  /** Whether the Snooze action is offered on it. */
  canSnooze: boolean;
};

export type Presented = {
  identifier: string;
  kind: NotificationKind | null;
  userId: string | null;
};

type Input = {
  now: number;
  userId: string;
  /** Every recent or upcoming dose of the user that is not yet recorded. */
  doses: ReminderDose[];
  snoozes: Record<string, Snooze>;
  /** Doses tapped as taken that the server has not heard about yet. */
  queued: ReadonlySet<string>;
  /** Identifiers of reminders that are scheduled and have not fired. */
  scheduled: string[];
  /** Notifications showing now. */
  presented: Presented[];
  max?: number;
};

export type Plan = {
  /** Schedules or replaces. */
  schedule: Planned[];
  cancel: string[];
  dismiss: string[];
};

/** Makes the device's reminders match the doses. Pure, so it can be tested. */
export function planReminders(input: Input): Plan {
  const { now, userId, doses, snoozes, queued, scheduled, presented } = input;
  const open = doses.filter((dose) => !queued.has(dose.id));

  const upcoming: Planned[] = [];
  // Doses whose scheduled reminder, if any, must be kept as it is.
  const keep = new Set<string>();
  for (const dose of open) {
    if (dose.status !== 'pending') continue;
    const snooze = snoozes[dose.id];
    const fireAt = snooze && snooze.until > now ? snooze.until : dose.scheduledAt;
    if (fireAt - now > IMMINENT_MS) {
      const canSnooze = snoozeUntil(fireAt, dose.scheduledAt, snooze?.count ?? 0) !== null;
      upcoming.push({ dose, fireAt, canSnooze });
    } else {
      // Due now or just past. Without exact alarms it may not have been delivered yet.
      keep.add(dose.id);
    }
  }
  upcoming.sort((a, b) => a.fireAt - b.fireAt || a.dose.id.localeCompare(b.dose.id));
  const schedule = upcoming.slice(0, input.max ?? MAX_REMINDERS);
  for (const { dose } of schedule) keep.add(dose.id);

  const openIds = new Set(open.map((dose) => dose.id));
  return {
    schedule,
    cancel: scheduled.filter((identifier) => {
      const doseId = doseIdOf(identifier);
      return doseId !== null && !keep.has(doseId);
    }),
    dismiss: presented
      .filter(({ identifier, kind, userId: owner }) => {
        const doseId = doseIdOf(identifier);
        if (doseId === null) return false;
        if (owner !== userId) return true;
        return kind !== 'notice' && !openIds.has(doseId);
      })
      .map((each) => each.identifier),
  };
}
