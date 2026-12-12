export const SNOOZE_MS = 10 * 60_000;
export const MAX_SNOOZES = 2;
/** A dose is marked missed this long after it is due; snoozing never reaches it. */
export const MISSED_AFTER_MS = 30 * 60_000;

/** When a snooze tapped at `now` would repeat, or null when it is not allowed. */
export function snoozeUntil(now: number, scheduledAt: number, used: number): number | null {
  if (used >= MAX_SNOOZES) return null;
  const until = now + SNOOZE_MS;
  return until < scheduledAt + MISSED_AFTER_MS ? until : null;
}
