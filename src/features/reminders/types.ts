// Shared by the planner, the engine and the notification adapter. No native imports.

/** A dose of the signed-in user that a reminder can be about. Times are epoch ms. */
export type ReminderDose = {
  id: string;
  scheduledAt: number;
  status: 'pending' | 'missed';
  revision: number;
  medicine: string;
};

/** Stored in the notification, so that a tap works without loading anything. */
export type ReminderData = {
  doseId: string;
  userId: string;
  /** The dose as the person saw it, for `set_dose_status`. */
  revision: number;
  scheduledAt: number;
  medicine: string;
};

/**
 * `reminder` can be acted on. `snoozed` confirms a snooze until the repeat
 * replaces it. `notice` reports what happened to a tap and stays until swiped. `stock` is a
 * low-stock or expiry alert, which belongs to no dose.
 */
export type NotificationKind = 'reminder' | 'snoozed' | 'notice' | 'stock';

export type Snooze = {
  /** Snoozes used for this dose. */
  count: number;
  /** When the latest repeat is due. */
  until: number;
};
