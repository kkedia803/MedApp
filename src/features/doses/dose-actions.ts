import { useFocusEffect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler } from 'react-native';

import type { Member } from '@/features/groups/groups-api';
import { formatTime, timeIn } from '@/features/medicines/date-time';
import type { DoseRecord, MarkStatus } from '@/features/reminders/dose-api';
import {
  cancelQueuedMark,
  markDose,
  syncReminders,
  undoDose,
} from '@/features/reminders/engine';
import { requestReminderSync } from '@/features/reminders/events';
import { queuedFor } from '@/features/reminders/store';
import { strings } from '@/i18n';

import { isOpen, isTooEarly, undoKind } from './dose-rules';
import type { Dose } from './doses-api';
import { statusLabel } from './status-badge';

export type DoseActionInput = {
  dose: Dose;
  owner: Member;
  /** To name who recorded it. */
  members: Member[];
  viewerId: string;
  /** False for someone who may only view: nothing is offered that changes the dose. */
  canEdit?: boolean;
  /** Set while the viewer's Taken or Skip is waiting to be sent. */
  queuedAs?: MarkStatus;
  now: number;
  /** Reloads the doses and the queue. */
  onChanged: () => Promise<void>;
  onQueueChanged: () => Promise<void>;
  /** Called as soon as a Taken or Skip is saved or queued, before anything reloads. */
  onRecorded?: (status: MarkStatus) => void;
  /**
   * Takes over saving a Taken or Skip, for a screen that moves on before the answer
   * comes: what shows this dose is then gone. See `useRecorder`.
   */
  record?: (status: MarkStatus, revision: number) => void;
  /** Called when a record has been undone. */
  onUndone?: () => void;
  /** Called once a choice is over, saved or cancelled: to put the screen reader back. */
  onSettled?: () => void;
};

/** `revision` is the one on screen when the person chose. */
type Choice = { status: MarkStatus; revision: number };
/** `retry` is offered only while the dose is as it was, at `revision`. */
export type Problem = { message: string; retry?: { run: () => void; revision: number } };

/**
 * Everything that can be done to one dose. Marking someone else's asks first. Only
 * whatever shows this dose is locked while it saves. Key the caller by the dose.
 */
export function useDoseActions(input: DoseActionInput) {
  const { owner, members, viewerId, now, onChanged, onQueueChanged, canEdit = true } = input;
  /** What was last saved here, shown until a reload catches up. */
  const [saved, setSaved] = useState<DoseRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [asked, setAsked] = useState<Choice | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  const dose = saved && saved.revision > input.dose.revision ? { ...input.dose, ...saved } : input.dose;
  const own = dose.userId === viewerId;
  const open = isOpen(dose.status);
  const queuedAs = open ? input.queuedAs : undefined;
  // Dropped as soon as anyone records or undoes the dose.
  const confirming = open && !queuedAs && asked?.revision === dose.revision ? asked : null;

  const clock = (at: number) => formatTime(timeIn(owner.timezone, at));
  const time = clock(dose.scheduledAt);
  const context = strings().dose.context(own ? null : owner.name, dose.medicine, time);
  const actor =
    members.find((member) => member.userId === dose.actedBy)?.name ?? strings().common.someoneElse;

  function cancel() {
    setAsked(null);
    input.onSettled?.();
  }

  // Android Back closes the question instead of leaving the screen.
  useFocusEffect(() => {
    if (!confirming) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) cancel();
      return true;
    });
    return () => back.remove();
  });

  /** Runs one change at a time, and reports one that could not even be tried. */
  async function save(change: () => Promise<void>, retry: () => void) {
    setSaving(true);
    setProblem(null);
    const { revision } = dose;
    try {
      await change();
    } catch {
      setProblem({ message: strings().dose.saveFailed, retry: { run: retry, revision } });
    }
    setSaving(false);
    setAsked(null);
  }

  function refuse(message: string) {
    setProblem({ message });
    // The dose may be about to disappear, taking its message with it.
    AccessibilityInfo.announceForAccessibility(`${context}. ${message}`);
    return onChanged();
  }

  const seen = (revision: number) => ({
    id: dose.id,
    revision,
    scheduledAt: dose.scheduledAt,
    medicine: dose.medicine,
  });

  function mark({ status, revision }: Choice): Promise<void> {
    const retry = () => mark({ status, revision });
    return save(async () => {
      const outcome = await markDose(seen(revision), status, viewerId);
      if (outcome.result === 'failed') throw new Error('not saved');
      if (outcome.result === 'queued') {
        input.onRecorded?.(status);
        await onQueueChanged();
      } else if (outcome.result === 'recorded') {
        setSaved(outcome.record);
        input.onRecorded?.(status);
        requestReminderSync();
        await onChanged();
      } else {
        await refuse(strings().dose.refusedMark[outcome.result]);
      }
      input.onSettled?.();
    }, retry);
  }

  function undoRecord(revision: number = dose.revision): Promise<void> {
    return save(
      async () => {
        const outcome = await undoDose(dose.id, revision);
        if (outcome.result === 'failed') throw new Error('not saved');
        if (outcome.result === 'recorded') {
          setSaved(outcome.record);
          input.onUndone?.();
          // Brings the reminder back.
          requestReminderSync();
          await onChanged();
        } else {
          await refuse(strings().dose.refusedUndo[outcome.result]);
        }
        input.onSettled?.();
      },
      () => undoRecord(revision),
    );
  }

  function withdraw(): Promise<void> {
    return save(async () => {
      await cancelQueuedMark(seen(dose.revision), own ? viewerId : null);
      requestReminderSync();
      await onQueueChanged();
    }, withdraw);
  }

  function sendNow(): Promise<void> {
    return save(async () => {
      await syncReminders();
      await onChanged();
      if ((await queuedFor(viewerId)).has(dose.id)) {
        setProblem({ message: strings().dose.stillNotSent });
      }
    }, sendNow);
  }

  function choose(status: MarkStatus) {
    const choice = { status, revision: dose.revision };
    setProblem(null);
    if (!own) setAsked(choice);
    else send(choice);
  }

  function send(choice: Choice): Promise<void> {
    if (!input.record) return mark(choice);
    setAsked(null);
    input.record(choice.status, choice.revision);
    return Promise.resolve();
  }

  return {
    dose,
    own,
    open,
    queuedAs,
    confirming,
    saving,
    problem,
    time,
    clock,
    context,
    actor,
    canEdit,
    tooEarly: isTooEarly(dose, now),
    undo: canEdit ? undoKind(dose, viewerId, now) : null,
    choose,
    confirm: () => (confirming ? send(confirming) : Promise.resolve()),
    cancel,
    undoRecord,
    withdraw,
    sendNow,
  };
}

export type DoseActions = ReturnType<typeof useDoseActions>;

/**
 * Says what became of a dose, whoever changed it: the screen reader hears it even after
 * the dose has left the place it was shown. Only the screen in front speaks.
 */
export function useAnnounceDoses(
  doses: Dose[],
  members: Member[],
  viewerId: string,
  focused: boolean,
) {
  const known = useRef(new Map<string, string>());

  // Another screen is in front, and speaks for what changes there: start afresh, or
  // returning would say it all a second time.
  useEffect(() => {
    if (!focused) known.current.clear();
  }, [focused]);

  useEffect(() => {
    if (!focused) return;
    for (const dose of doses) {
      const current = `${dose.status} ${dose.revision}`;
      const before = known.current.get(dose.id);
      known.current.set(dose.id, current);
      if (before === undefined || before === current) continue;
      const owner = members.find((member) => member.userId === dose.userId);
      if (!owner) continue;
      const words = strings();
      const context = words.dose.context(
        dose.userId === viewerId ? null : owner.name,
        dose.medicine,
        formatTime(timeIn(owner.timezone, dose.scheduledAt)),
      );
      const by = isOpen(dose.status)
        ? null
        : (members.find((member) => member.userId === dose.actedBy)?.name ?? words.common.someoneElse);
      AccessibilityInfo.announceForAccessibility(
        words.dose.announceBy(context, statusLabel(dose.status), by),
      );
    }
  }, [doses, members, viewerId, focused]);
}
