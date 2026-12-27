import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MarkStatus } from './dose-api';
import type { Said } from './stock-alerts';
import type { Snooze } from './types';

// What must survive the app being killed. Dose ids only: no names.

/** A Taken or Skip that the server has not confirmed. `userId` is who tapped it. */
export type QueuedMark = {
  doseId: string;
  userId: string;
  revision: number;
  status: MarkStatus;
  tappedAt: number;
};

const QUEUE = 'medapp.reminders.queue';
const SNOOZES = 'medapp.reminders.snoozes';
const HANDLED = 'medapp.reminders.handled';
const PROMPT = 'medapp.reminders.promptDismissed';
const STOCK = 'medapp.reminders.stockAlerts';
const HANDLED_KEPT = 100;
/** Per person, and kept through sign out. */
const offKey = (userId: string) => `medapp.reminders.off.${userId}`;

async function read<T>(key: string, fallback: T): Promise<T> {
  const value = await AsyncStorage.getItem(key);
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export const readQueue = () => read<QueuedMark[]>(QUEUE, []);
export const writeQueue = (queue: QueuedMark[]) => write(QUEUE, queue);

export async function unqueue(doseId: string): Promise<void> {
  await writeQueue((await readQueue()).filter((each) => each.doseId !== doseId));
}

/** This person's unsent marks, by dose. */
export async function queuedFor(userId: string): Promise<Map<string, MarkStatus>> {
  const mine = (await readQueue()).filter((each) => each.userId === userId);
  return new Map(mine.map((each) => [each.doseId, each.status]));
}

export const readSnoozes = () => read<Record<string, Snooze>>(SNOOZES, {});
export const writeSnoozes = (snoozes: Record<string, Snooze>) => write(SNOOZES, snoozes);

export async function setSnooze(doseId: string, snooze: Snooze | null): Promise<void> {
  const snoozes = await readSnoozes();
  if (snooze) snoozes[doseId] = snooze;
  else delete snoozes[doseId];
  await writeSnoozes(snoozes);
}

/** Android can deliver one tap twice: to the background task and to the running app. */
export async function wasHandled(key: string): Promise<boolean> {
  return (await read<string[]>(HANDLED, [])).includes(key);
}

export async function markHandled(key: string): Promise<void> {
  const handled = await read<string[]>(HANDLED, []);
  await write(HANDLED, [...handled, key].slice(-HANDLED_KEPT));
}

/** What this person has been told about stock and expiry, by medicine id. */
export async function readStockSaid(userId: string): Promise<Record<string, Said>> {
  const stored = await read<{ userId?: string; said?: Record<string, Said> }>(STOCK, {});
  return (stored.userId === userId && stored.said) || {};
}
export const writeStockSaid = (userId: string, said: Record<string, Said>) =>
  write(STOCK, { userId, said });

/** On sign out. Queued taps stay: they are sent only when that person is back. */
export const clearReminderState = () => AsyncStorage.multiRemove([SNOOZES, HANDLED, STOCK]);

/** Whether this person turned reminders off on this phone. */
export const areRemindersOff = async (userId: string) =>
  (await AsyncStorage.getItem(offKey(userId))) !== null;

export const setRemindersOff = (userId: string, off: boolean) =>
  off ? AsyncStorage.setItem(offKey(userId), '1') : AsyncStorage.removeItem(offKey(userId));

/** For a deleted account: its unsent marks and preference. */
export async function forgetUser(userId: string): Promise<void> {
  await writeQueue((await readQueue()).filter((each) => each.userId !== userId));
  await setRemindersOff(userId, false);
}

export const isPromptDismissed = async () => (await AsyncStorage.getItem(PROMPT)) !== null;
export const dismissPrompt = () => AsyncStorage.setItem(PROMPT, '1');
