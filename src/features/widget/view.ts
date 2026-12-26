// What the home screen widget says. Pure, so it can be tested.

import { formatDay, formatTime, toDate, toTime } from '@/features/medicines/date-time';
import { strings } from '@/i18n';

/** How long a dose that has come due stays on the widget. */
export const DUE_MS = 30 * 60_000;
export const SNAPSHOT_DAYS = 7;

export type SnapshotDose = {
  id: string;
  scheduledAt: number;
  /** Only kept while the person asked for names on the widget. */
  name?: string;
};

export type Snapshot = { userId: string; doses: SnapshotDose[] };

export type WidgetView = { heading: string; lines: string[] };

export type DoseInput = { id: string; scheduledAt: number; status: string; medicine: string };

/** The doses worth keeping for the widget: waiting ones, not tapped, not long past. */
export function toSnapshot(
  userId: string,
  doses: DoseInput[],
  queued: ReadonlySet<string>,
  showNames: boolean,
  now: number,
): Snapshot {
  const until = now + SNAPSHOT_DAYS * 24 * 60 * 60_000;
  return {
    userId,
    doses: doses
      .filter(
        (dose) =>
          dose.status === 'pending' &&
          !queued.has(dose.id) &&
          dose.scheduledAt > now - DUE_MS &&
          dose.scheduledAt <= until,
      )
      .map(({ id, scheduledAt, medicine }) => ({
        id,
        scheduledAt,
        ...(showNames ? { name: medicine } : {}),
      })),
  };
}

/**
 * `userId` is who is signed in: null when nobody is, undefined when that cannot be
 * told right now. A snapshot of anyone else is never shown.
 */
export function widgetView(
  snapshot: Snapshot | null,
  userId: string | null | undefined,
  now: number,
): WidgetView {
  const words = strings().widget;
  if (!snapshot || userId === null || (userId !== undefined && userId !== snapshot.userId)) {
    return { heading: 'MedApp', lines: [words.open] };
  }

  const waiting = snapshot.doses
    .filter((dose) => dose.scheduledAt > now - DUE_MS)
    .sort((a, b) => a.scheduledAt - b.scheduledAt);
  const [first] = waiting;
  if (!first) return { heading: words.nothing, lines: [words.open] };

  const together = waiting.filter((dose) => dose.scheduledAt === first.scheduledAt);
  const at = new Date(first.scheduledAt);
  const names = together.flatMap((dose) => (dose.name ? [dose.name] : []));

  return {
    heading: first.scheduledAt <= now ? words.due : words.next,
    lines: [
      formatTime(toTime(at)),
      // The date, not "today": Android may redraw this much later.
      formatDay(toDate(at)),
      names.length ? names.join(', ') : words.count(together.length),
    ],
  };
}
