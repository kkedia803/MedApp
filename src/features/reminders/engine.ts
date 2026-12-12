import {
  currentUser,
  fetchDoseState,
  fetchReminderDoses,
  type MarkStatus,
  type Refusal,
  setDoseStatus,
  type StatusReply,
} from './dose-api';
import { notifyDosesChanged } from './events';
import * as notifications from './notifications';
import { identifierFor, IMMINENT_MS, planReminders } from './plan';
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

/** Queued marks older than this are dropped. */
const QUEUE_KEEP_MS = 7 * 24 * 60 * 60_000;

export const OFFLINE_NOTICE = "Not sent yet. MedApp will record it when you're back online.";

const REFUSED: Record<Refusal, string> = {
  changed: 'Not recorded: this dose was changed or already recorded. Open MedApp.',
  gone: 'Not recorded: this dose is no longer scheduled. Open MedApp.',
  'too-early': "Not recorded: it's too early to record this dose. Open MedApp.",
};

async function forget(doseId: string): Promise<void> {
  await notifications.cancel(identifierFor(doseId));
  await store.setSnooze(doseId, null);
}

/** Takes a dose's notification away, scheduled or showing. */
async function silence(doseId: string): Promise<void> {
  await forget(doseId);
  await notifications.dismiss(identifierFor(doseId));
}

/** Sends the queued marks of the signed-in user. */
async function flush(userId: string, known: Map<string, ReminderData> = new Map()): Promise<void> {
  for (const item of await store.readQueue()) {
    const stale = Date.now() - item.tappedAt > QUEUE_KEEP_MS;
    if (!stale && item.userId !== userId) continue;
    const result = stale
      ? null
      : (await setDoseStatus(item.doseId, item.status, item.revision)).result;
    // Stays queued. One that keeps failing must not hold back the others.
    if (result === 'retry') continue;

    await store.unqueue(item.doseId);
    notifyDosesChanged();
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
    await store.writeQueue([
      ...queue,
      { doseId, userId, revision, status: 'taken', tappedAt: Date.now() },
    ]);
  }
  await silence(doseId);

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

/** A dose as the person saw it when they tapped. */
export type SeenDose = { id: string; revision: number; scheduledAt: number; medicine: string };

export type MarkOutcome = Exclude<StatusReply, { result: 'retry' }> | { result: 'queued' | 'failed' };

/**
 * Taken or Skip from a screen, for the signed-in user's own dose or another
 * member's. Offline it is queued like a notification tap. A refusal changes
 * nothing on the phone.
 */
export function markDose(dose: SeenDose, status: MarkStatus, userId: string): Promise<MarkOutcome> {
  return serially(async () => {
    const user = await currentUser();
    if (user.kind === 'signed-out' || (user.kind === 'user' && user.id !== userId)) {
      return { result: 'failed' };
    }
    const { id: doseId, revision } = dose;
    // Saved before sending, so a killed app still sends it later.
    await store.unqueue(doseId);
    await store.writeQueue([
      ...(await store.readQueue()),
      { doseId, userId, revision, status, tappedAt: Date.now() },
    ]);
    const reply: StatusReply =
      user.kind === 'user'
        ? await setDoseStatus(doseId, status, revision)
        : { result: 'retry' };
    if (reply.result !== 'retry') await store.unqueue(doseId);
    if (reply.result === 'recorded' || reply.result === 'retry') {
      // Only tidying: the next sync does it again if this fails.
      await silence(doseId).catch(() => {});
    }
    return reply.result === 'retry' ? { result: 'queued' } : reply;
  });
}

export type UndoOutcome = Exclude<StatusReply, { result: 'retry' }> | { result: 'failed' };

/**
 * Puts a recorded dose back. Never queued: sent late, it would be outside the
 * time allowed. Call `requestReminderSync` afterwards to bring the reminder back.
 */
export function undoDose(doseId: string, revision: number): Promise<UndoOutcome> {
  return serially(async () => {
    const reply = await setDoseStatus(doseId, 'pending', revision);
    if (reply.result === 'retry') return { result: 'failed' };
    // A mark still queued for it (its reply was lost) has been superseded.
    if (reply.result === 'recorded') await store.unqueue(doseId);
    return reply;
  });
}

/** Withdraws a mark that has not been sent. `userId` is set for one's own dose. */
export function cancelQueuedMark(dose: SeenDose, userId: string | null): Promise<void> {
  return serially(async () => {
    if (!(await store.readQueue()).some((item) => item.doseId === dose.id)) return;
    await store.unqueue(dose.id);
    await notifications.dismiss(identifierFor(dose.id));
    // The tap cancelled the reminder. Put it back here: offline, a sync cannot.
    if (userId && dose.scheduledAt - Date.now() > IMMINENT_MS) {
      const { id: doseId, revision, scheduledAt, medicine } = dose;
      await notifications.scheduleReminder(
        { doseId, userId, revision, scheduledAt, medicine },
        scheduledAt,
        true,
      );
    }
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
 * Sends queued marks, then makes the scheduled reminders match the database.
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
