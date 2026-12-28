import { useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { DoseRecord, MarkStatus } from '@/features/reminders/dose-api';
import { markDose } from '@/features/reminders/engine';
import { requestReminderSync } from '@/features/reminders/events';
import { strings } from '@/i18n';

import { isOpen } from './dose-rules';
import type { Dose } from './doses-api';

/** A second tap this soon after the first is a double tap, not another dose. */
export const DOUBLE_TAP_MS = 500;

/** What went wrong with the last tap. `retry` is only for a save that could not be tried. */
export type Notice = {
  message: string;
  retry?: { run: () => void; doseId: string; revision: number; context: string };
};

type Input = {
  viewerId: string;
  refresh: () => Promise<void>;
  refreshQueue: () => Promise<void>;
};

/**
 * Taken and Skip for a screen that does not wait: the dose counts as recorded from
 * the tap, so the next one is there at once, and comes back with a message if the
 * save fails or is refused.
 */
export function useRecorder({ viewerId, refresh, refreshQueue }: Input) {
  const [sending, setSending] = useState<ReadonlyMap<string, MarkStatus>>(new Map());
  /** What the server answered, shown until a reload catches up. */
  const [saved, setSaved] = useState<ReadonlyMap<string, DoseRecord>>(new Map());
  const [notice, setNotice] = useState<Notice>();
  const lastTap = useRef(0);

  function change<T>(map: ReadonlyMap<string, T>, id: string, value?: T) {
    const next = new Map(map);
    if (value === undefined) next.delete(id);
    else next.set(id, value);
    return next;
  }

  async function record(dose: Dose, status: MarkStatus, context: string): Promise<void> {
    setNotice(undefined);
    setSending((map) => change(map, dose.id, status));
    const { id, revision, scheduledAt, medicine } = dose;
    try {
      const outcome = await markDose({ id, revision, scheduledAt, medicine }, status, viewerId);
      if (outcome.result === 'failed') throw new Error('not saved');
      if (outcome.result === 'queued') {
        await refreshQueue();
      } else if (outcome.result === 'recorded') {
        setSaved((map) => change(map, id, outcome.record));
        requestReminderSync();
        await refresh();
      } else {
        const message = strings().dose.refusedMark[outcome.result];
        setNotice({ message });
        AccessibilityInfo.announceForAccessibility(`${context}. ${message}`);
        await refresh();
      }
    } catch {
      setNotice({
        message: strings().dose.saveFailed,
        retry: { run: () => record(dose, status, context), doseId: id, revision, context },
      });
    }
    setSending((map) => change(map, id));
  }

  return {
    record,
    notice,
    /** The doses as they will be once what was tapped is saved. */
    apply: (doses: Dose[]): Dose[] =>
      doses.map((dose) => {
        const answer = saved.get(dose.id);
        if (answer && answer.revision > dose.revision) return { ...dose, ...answer };
        const status = sending.get(dose.id);
        return status && isOpen(dose.status) ? { ...dose, status } : dose;
      }),
    /** False for the second half of a double tap. */
    accept: () => {
      const now = Date.now();
      if (now - lastTap.current < DOUBLE_TAP_MS) return false;
      lastTap.current = now;
      return true;
    },
    /** After an undo: what was saved here no longer counts. */
    forget: (id: string) => setSaved((map) => change(map, id)),
    clearNotice: () => setNotice(undefined),
  };
}
