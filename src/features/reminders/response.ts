import type { ReminderData } from './types';

/** A tap on one of a reminder's action buttons. */
export type ActionTap = {
  action: string;
  data: ReminderData;
  /** The same for every delivery of one tap, different for the next reminder. */
  key: string;
};

type Raw = {
  actionIdentifier?: unknown;
  notification?: {
    date?: unknown;
    request?: { identifier?: unknown; content?: { data?: unknown; dataString?: unknown } };
  };
};

/**
 * Reads a notification response. The background task gets the data as a JSON
 * string (`dataString`), the response listener as an object (`data`).
 */
export function readTap(response: unknown): ActionTap | null {
  const { actionIdentifier, notification } = (response ?? {}) as Raw;
  const content = notification?.request?.content;
  if (typeof actionIdentifier !== 'string' || !content) return null;

  let data = content.data as Partial<ReminderData> | null | undefined;
  if (!data && typeof content.dataString === 'string') {
    try {
      data = JSON.parse(content.dataString) as Partial<ReminderData>;
    } catch {
      return null;
    }
  }
  if (
    !data ||
    typeof data.doseId !== 'string' ||
    typeof data.userId !== 'string' ||
    typeof data.revision !== 'number' ||
    typeof data.scheduledAt !== 'number' ||
    typeof data.medicine !== 'string'
  ) {
    return null;
  }
  const { doseId, userId, revision, scheduledAt, medicine } = data;
  return {
    action: actionIdentifier,
    data: { doseId, userId, revision, scheduledAt, medicine },
    key: `${doseId}|${String(notification?.date)}|${actionIdentifier}`,
  };
}
