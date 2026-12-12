import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Snooze } from './types';

// What must survive the app being killed. Dose ids only: no names.

/** A Taken tap that the server has not confirmed. */
export type QueuedTaken = { doseId: string; userId: string; revision: number; tappedAt: number };

const QUEUE = 'medapp.reminders.queue';
const SNOOZES = 'medapp.reminders.snoozes';
const HANDLED = 'medapp.reminders.handled';
const PROMPT = 'medapp.reminders.promptDismissed';
const HANDLED_KEPT = 100;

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

export const readQueue = () => read<QueuedTaken[]>(QUEUE, []);
export const writeQueue = (queue: QueuedTaken[]) => write(QUEUE, queue);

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

/** On sign out. Queued taps stay: they are sent only when that person is back. */
export const clearReminderState = () => AsyncStorage.multiRemove([SNOOZES, HANDLED]);

export const isPromptDismissed = async () => (await AsyncStorage.getItem(PROMPT)) !== null;
export const dismissPrompt = () => AsyncStorage.setItem(PROMPT, '1');
