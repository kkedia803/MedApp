import {
  currentUser,
  fetchDoseState,
  fetchReminderDoses,
  type MarkStatus,
  setDoseStatus,
  type StatusReply,
} from './dose-api';
import { redrawWidget } from '@/features/widget/draw';
import * as widget from '@/features/widget/store';
import { toSnapshot } from '@/features/widget/view';

import { notifyDosesChanged } from './events';
import * as notifications from './notifications';
import { doseIdOf, identifierFor, IMMINENT_MS, planReminders } from './plan';
import { type ActionTap, readTap } from './response';
import { MISSED_AFTER_MS, snoozeUntil } from './rules';
import * as store from './store';
import { expiryFireAt } from './stock-alerts';
import { forgetUnfiredStockAlerts, syncStockAlerts } from './stock-sync';
import type { ReminderData, ReminderDose } from './types';
import { strings } from '@/i18n';
import { loadLanguage } from '@/i18n/choice';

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

const alreadyRecorded = (at: number | null) =>
  strings().notifications.already(at === null ? null : notifications.formatReminderTime(at));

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
    const reply = stale
      ? null
      : await setDoseStatus(item.doseId, item.status, item.revision, item.tappedAt);
    // Stays queued. One that keeps failing must not hold back the others.
    if (reply?.result === 'retry') continue;

    await store.unqueue(item.doseId);
    notifyDosesChanged();
    await forget(item.doseId);
    // Only the message: the medicine name is not known on a later retry.
    const data = known.get(item.doseId) ?? { ...item, scheduledAt: 0, medicine: '' };
    if (reply === null) {
      // Addressed to whoever is signed in, or the next sync would take it away.
      await notifications.showNow('notice', { ...data, userId }, strings().notifications.stale);
    } else if (reply.result !== 'recorded') {
      await notifications.showNow('notice', data, strings().notifications.refused[reply.result]);
    } else if (reply.record.actedBy !== userId) {
      await notifications.showNow('notice', data, alreadyRecorded(reply.record.actedAt));
    } else {
      await notifications.dismiss(identifierFor(item.doseId));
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
  await changeWidget(userId, doseId).catch(() => {});

  const user = await currentUser();
  if (user.kind === 'user') await flush(user.id, new Map([[doseId, data]]));
  if ((await store.readQueue()).some((item) => item.doseId === doseId)) {
    await notifications.showNow('notice', data, strings().notifications.offline);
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
      strings().notifications.movedTo(notifications.formatReminderTime(until)),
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
        ? strings().notifications.wasRecorded
        : strings().notifications.noLonger,
    );
  }
}

/**
 * Whether the app may offer "remind me in 10 minutes" for your own dose: reminders are
 * on and allowed, the dose is due, and the notification's limits allow another snooze.
 */
export async function canSnoozeDose(dose: SeenDose, userId: string): Promise<boolean> {
  const now = Date.now();
  // Before it is due, ten minutes from now would bring the reminder forward.
  if (now < dose.scheduledAt || (await store.areRemindersOff(userId))) return false;
  if (!(await notifications.areAllowed())) return false;
  const previous = (await store.readSnoozes())[dose.id];
  if (previous && previous.until > now) return false;
  return snoozeUntil(now, dose.scheduledAt, previous?.count ?? 0) !== null;
}

/**
 * The same as the notification's Snooze, from the app. Returns when the reminder will
 * come again, or null when it cannot.
 */
export function snoozeDose(dose: SeenDose, userId: string): Promise<number | null> {
  return serially(async () => {
    if (!(await canSnoozeDose(dose, userId))) return null;
    const { id: doseId, revision, scheduledAt, medicine } = dose;
    const data = { doseId, userId, revision, scheduledAt, medicine };
    await snooze({ data } as ActionTap);
    return (await store.readSnoozes())[doseId]?.until ?? null;
  });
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
    // The app may have been closed: its language is not known yet.
    await loadLanguage();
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
      await changeWidget(userId, doseId).catch(() => {});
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
    if (userId) await changeWidget(userId, dose.id, dose).catch(() => {});
    // The tap cancelled the reminder. Put it back here: offline, a sync cannot.
    if (!userId || (await store.areRemindersOff(userId))) return;
    const { id: doseId, revision, scheduledAt, medicine } = dose;
    const data = { doseId, userId, revision, scheduledAt, medicine };
    const now = Date.now();
    if (scheduledAt - now > IMMINENT_MS) {
      await notifications.scheduleReminder(data, scheduledAt, true);
    } else if (now < scheduledAt + MISSED_AFTER_MS) {
      // Due already, and not yet missed.
      await notifications.presentReminder(data, snoozeUntil(now, scheduledAt, 0) !== null);
    }
  });
}

/** Keeps the widget's copy of the coming doses, and redraws it. */
async function updateWidget(userId: string, doses: ReminderDose[]): Promise<void> {
  const queued = new Set((await store.readQueue()).map((item) => item.doseId));
  const snapshot = toSnapshot(userId, doses, queued, await widget.areNamesShown(), Date.now());
  await widget.writeSnapshot(snapshot);
  await redrawWidget(userId);
}

/** Takes one dose off the widget, or puts it back, without asking the server. */
async function changeWidget(userId: string, doseId: string, back?: SeenDose): Promise<void> {
  const snapshot = await widget.readSnapshot();
  if (snapshot?.userId !== userId) return;
  const doses = snapshot.doses.filter((dose) => dose.id !== doseId);
  if (back) {
    const { id, scheduledAt, medicine } = back;
    const name = (await widget.areNamesShown()) ? { name: medicine } : {};
    doses.push({ id, scheduledAt, ...name });
  }
  await widget.writeSnapshot({ userId, doses });
  await redrawWidget(userId);
}

/** Names on the widget, or not. Turning them off takes effect at once, even offline. */
export function setWidgetNames(userId: string, shown: boolean): Promise<void> {
  return serially(async () => {
    await widget.setNamesShown(shown);
    const snapshot = await widget.readSnapshot();
    if (!shown && snapshot) {
      await widget.writeSnapshot({
        ...snapshot,
        doses: snapshot.doses.map(({ id, scheduledAt }) => ({ id, scheduledAt })),
      });
      await redrawWidget(userId);
    }
  });
}

async function clear(): Promise<void> {
  // First: a home screen is the place others can see.
  await widget.clearWidgetStore();
  await redrawWidget(null).catch(() => {});
  await notifications.cancelEverything();
  await store.clearReminderState();
}

/** Cancels every reminder, on sign out. */
export function clearReminders(): Promise<void> {
  return serially(clear);
}

/** Takes away every reminder, scheduled or showing. Messages and group alerts stay. */
async function silenceAll(): Promise<void> {
  for (const identifier of await notifications.scheduledIdentifiers()) {
    await notifications.cancel(identifier);
  }
  for (const { identifier, kind } of await notifications.presentedNotifications()) {
    if (kind !== 'notice' && doseIdOf(identifier) !== null) {
      await notifications.dismiss(identifier);
    }
  }
  await store.writeSnoozes({});
}

/**
 * This person's choice for this phone. Turning off takes effect at once, even
 * offline. Call `requestReminderSync` afterwards; after turning on, that brings
 * the reminders back.
 */
export function setReminders(userId: string, on: boolean): Promise<void> {
  return serially(async () => {
    await store.setRemindersOff(userId, !on);
    if (!on) {
      await silenceAll();
      await forgetUnfiredStockAlerts(userId);
    }
  });
}

/** Cancels every reminder and drops what is stored for a deleted account. */
export function forgetReminders(userId: string): Promise<void> {
  return serially(async () => {
    await clear();
    await store.forgetUser(userId);
  });
}

export type SyncResult = {
  /** The user has a dose still to come, and reminders are on. */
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

    await loadLanguage();
    await notifications.setUpNotifications();
    await flush(user.id);
    if (await store.areRemindersOff(user.id)) {
      await silenceAll();
      await forgetUnfiredStockAlerts(user.id);
      // The widget does not depend on reminders.
      await fetchReminderDoses(user.id, Date.now())
        .then((doses) => updateWidget(user.id, doses))
        .catch(() => {});
      return { upcoming: false };
    }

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
    await updateWidget(user.id, doses).catch(() => {});
    // Stock and expiry are extra: failing must not fail the reminders, and changes nothing.
    await syncStockAlerts(user.id).catch(() => {});
    return { upcoming: doses.some((dose) => dose.status === 'pending' && dose.scheduledAt > now) };
  });
}

/**
 * Waiting alerts carry their words: writes them again, in place, so that this needs no
 * server. Call it once the new language is in use. One already due is left to be delivered.
 */
export function rewriteWaitingAlerts(): Promise<void> {
  return serially(async () => {
    for (const { identifier, groupId } of await notifications.scheduledStockAlerts()) {
      const fireAt = expiryFireAt(identifier);
      if (fireAt !== null && fireAt > Date.now() + IMMINENT_MS) {
        await notifications.scheduleStockAlert('expiry', identifier, groupId, fireAt);
      }
    }
  });
}
