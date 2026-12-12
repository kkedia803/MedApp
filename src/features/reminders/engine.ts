import {
  currentUser,
  fetchDoseState,
  fetchReminderDoses,
  recordTaken,
  type TakenResult,
} from './dose-api';
import * as notifications from './notifications';
import { identifierFor, planReminders } from './plan';
import { type ActionTap, readTap } from './response';
import { snoozeUntil } from './rules';
import * as store from './store';
import type { ReminderData } from './types';

// Everything that changes reminders runs one at a time, so that a sync cannot
// reschedule a dose while a tap on it is being handled.
let last: Promise<unknown> = Promise.resolve();

function serially<T>(task: () => Promise<T>): Promise<T> {
  const next = last.then(task, task);
  last = next.catch(() => {});
  return next;
}

/** Queued taps older than this are dropped. */
const QUEUE_KEEP_MS = 7 * 24 * 60 * 60_000;

export const OFFLINE_NOTICE = "Not sent yet. MedApp will record it when you're back online.";

const REFUSED: Record<Exclude<TakenResult, 'recorded' | 'retry'>, string> = {
  changed: 'Not recorded: this dose was changed or already recorded. Open MedApp.',
  gone: 'Not recorded: this dose is no longer scheduled. Open MedApp.',
  'too-early': "Not recorded: it's too early to record this dose. Open MedApp.",
};

async function forget(doseId: string): Promise<void> {
  await notifications.cancel(identifierFor(doseId));
  await store.setSnooze(doseId, null);
}

/** Sends the queued Taken taps of the signed-in user. */
async function flush(userId: string, known: Map<string, ReminderData> = new Map()): Promise<void> {
  for (const item of await store.readQueue()) {
    const stale = Date.now() - item.tappedAt > QUEUE_KEEP_MS;
    if (!stale && item.userId !== userId) continue;
    const result = stale ? null : await recordTaken(item.doseId, item.revision);
    // Stays queued. One that keeps failing must not hold back the others.
    if (result === 'retry') continue;

    const queue = await store.readQueue();
    await store.writeQueue(queue.filter((each) => each.doseId !== item.doseId));
    if (result === null) continue;
    await forget(item.doseId);
    if (result === 'recorded') {
      await notifications.dismiss(identifierFor(item.doseId));
    } else {
      // Only the message: the medicine name is not known on a later retry.
      const data = known.get(item.doseId) ?? { ...item, scheduledAt: 0, medicine: '' };
      await notifications.showNow('notice', data, REFUSED[result]);
    }
  }
}

async function taken({ data }: ActionTap): Promise<void> {
  const { doseId, userId, revision } = data;
  const queue = await store.readQueue();
  // Saved before anything else, so a killed app still sends it later.
  if (!queue.some((item) => item.doseId === doseId)) {
    await store.writeQueue([...queue, { doseId, userId, revision, tappedAt: Date.now() }]);
  }
  await forget(doseId);
  await notifications.dismiss(identifierFor(doseId));

  const user = await currentUser();
  if (user.kind === 'user') await flush(user.id, new Map([[doseId, data]]));
  if ((await store.readQueue()).some((item) => item.doseId === doseId)) {
    await notifications.showNow('notice', data, OFFLINE_NOTICE);
  }
}

async function snooze({ data }: ActionTap): Promise<void> {
  const { doseId, scheduledAt } = data;
  const now = Date.now();
  const previous = (await store.readSnoozes())[doseId];
  // Already waiting for its repeat.
  if (previous && previous.until > now) return;

  const count = previous?.count ?? 0;
  const until = snoozeUntil(now, scheduledAt, count);
  if (until === null) {
    await notifications.showWithoutSnooze(data);
  } else {
    await store.setSnooze(doseId, { count: count + 1, until });
    await notifications.showNow(
      'snoozed',
      data,
      `Reminder moved to ${notifications.formatReminderTime(until)}.`,
    );
    const canSnoozeAgain = snoozeUntil(until, scheduledAt, count + 1) !== null;
    // Scheduled before asking the server, which may be slow or unreachable.
    await notifications.scheduleReminder(data, until, canSnoozeAgain);
  }

  const state = await fetchDoseState(doseId);
  if (state === 'recorded' || state === 'gone') {
    await forget(doseId);
    await notifications.showNow(
      'notice',
      data,
      state === 'recorded'
        ? 'This dose was already recorded.'
        : 'This dose is no longer scheduled. Open MedApp.',
    );
  }
}

/** Handles a Taken or Snooze tap, once. Other responses are ignored. */
export function handleResponse(response: unknown): Promise<void> {
  const tap = readTap(response);
  if (!tap) return Promise.resolve();
  const run =
    tap.action === notifications.TAKEN_ACTION
      ? taken
      : tap.action === notifications.SNOOZE_ACTION
        ? snooze
        : null;
  if (!run) return Promise.resolve();

  return serially(async () => {
    if (await store.wasHandled(tap.key)) return;
    const user = await currentUser();
    // A reminder left over from someone who has signed out of this phone.
    if (user.kind === 'signed-out' || (user.kind === 'user' && user.id !== tap.data.userId)) {
      await notifications.dismiss(identifierFor(tap.data.doseId));
      return;
    }
    await run(tap);
    await store.markHandled(tap.key);
  });
}

async function clear(): Promise<void> {
  await notifications.cancelEverything();
  await store.clearReminderState();
}

/** Cancels every reminder, on sign out. */
export function clearReminders(): Promise<void> {
  return serially(clear);
}

export type SyncResult = {
  /** The user has a dose still to come. */
  upcoming: boolean;
};

/**
 * Sends queued taps, then makes the scheduled reminders match the database.
 * Returns null when nothing could be checked; existing reminders then stay.
 */
export function syncReminders(): Promise<SyncResult | null> {
  return serially(async () => {
    const user = await currentUser();
    if (user.kind === 'signed-out') await clear();
    if (user.kind !== 'user') return null;

    await notifications.setUpNotifications();
    await flush(user.id);

    let doses;
    try {
      doses = await fetchReminderDoses(user.id, Date.now());
    } catch {
      return null;
    }

    const now = Date.now();
    const snoozes = await store.readSnoozes();
    const plan = planReminders({
      now,
      userId: user.id,
      doses,
      snoozes,
      queued: new Set((await store.readQueue()).map((item) => item.doseId)),
      scheduled: await notifications.scheduledIdentifiers(),
      presented: await notifications.presentedNotifications(),
    });

    for (const identifier of plan.cancel) await notifications.cancel(identifier);
    for (const identifier of plan.dismiss) await notifications.dismiss(identifier);
    for (const planned of plan.schedule) {
      await notifications.scheduleReminder(
        notifications.reminderFor(planned, user.id),
        planned.fireAt,
        planned.canSnooze,
      );
    }

    const ids = new Set(doses.map((dose) => dose.id));
    await store.writeSnoozes(
      Object.fromEntries(Object.entries(snoozes).filter(([doseId]) => ids.has(doseId))),
    );
    return { upcoming: doses.some((dose) => dose.status === 'pending' && dose.scheduledAt > now) };
  });
}
