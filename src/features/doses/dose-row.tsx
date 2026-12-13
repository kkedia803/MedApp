import { router, useFocusEffect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, type HostInstance, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmAction } from '@/components/confirm-action';
import { GradientCard } from '@/components/gradient-card';
import { Message } from '@/components/message';
import { PillArt } from '@/components/pill-art';
import type { Member } from '@/features/groups/groups-api';
import { formatTime, timeIn } from '@/features/medicines/date-time';
import { FOOD_NOTES } from '@/features/medicines/look';
import type { DoseRecord, MarkStatus } from '@/features/reminders/dose-api';
import {
  cancelQueuedMark,
  markDose,
  syncReminders,
  undoDose,
} from '@/features/reminders/engine';
import { requestReminderSync } from '@/features/reminders/events';
import { queuedFor } from '@/features/reminders/store';
import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { EARLY_MS, isOpen, isTooEarly, UNDO_MS, undoKind } from './dose-rules';
import type { Dose } from './doses-api';
import { StatusBadge, statusLabel } from './status-badge';

type Props = {
  dose: Dose;
  owner: Member;
  /** To name who recorded it. */
  members: Member[];
  viewerId: string;
  /** Set while the viewer's Taken or Skip is waiting to be sent. */
  queuedAs?: MarkStatus;
  now: number;
  /** Reloads the doses and the queue. */
  onChanged: () => Promise<void>;
  onQueueChanged: () => Promise<void>;
  /** The violet "next up" card, for the viewer's own dose. */
  hero?: boolean;
};

/** `revision` is the one on screen when the person chose. */
type Choice = { status: MarkStatus; revision: number };
/** `retry` is offered only while the dose is as it was, at `revision`. */
type Problem = { message: string; retry?: { run: () => void; revision: number } };

const REFUSALS = {
  mark: {
    changed: 'Not saved: this dose was already changed.',
    gone: 'This dose is no longer scheduled.',
    'too-early': "It's too early to record this dose.",
  },
  undo: {
    changed: 'Not undone: this record can no longer be undone.',
    gone: 'This dose is no longer scheduled.',
    'too-early': "It's too early to change this dose.",
  },
};

/**
 * One dose: what it is, its status, and what the viewer can do about it. Marking
 * someone else's dose asks first. Only this row is locked while it saves.
 */
export function DoseRow(props: Props) {
  const { owner, members, viewerId, now, onChanged, onQueueChanged, hero = false } = props;
  const { colors, typography, spacing } = useTheme();
  /** What this row last saved, shown until a reload catches up. */
  const [saved, setSaved] = useState<DoseRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [asked, setAsked] = useState<Choice | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const heading = useRef<HostInstance>(null);

  const dose = saved && saved.revision > props.dose.revision ? { ...props.dose, ...saved } : props.dose;
  const own = dose.userId === viewerId;
  const open = isOpen(dose.status);
  const queuedAs = open ? props.queuedAs : undefined;
  // Dropped as soon as anyone records or undoes the dose.
  const confirming = open && !queuedAs && asked?.revision === dose.revision ? asked : null;
  const tooEarly = isTooEarly(dose, now);
  const undo = undoKind(dose, viewerId, now);

  const clock = (at: number) => formatTime(timeIn(owner.timezone, at));
  const time = clock(dose.scheduledAt);
  const context = `${own ? '' : `${owner.name}'s `}${dose.medicine} at ${time}`;
  const actor = members.find((member) => member.userId === dose.actedBy)?.name ?? 'a former member';

  // Says what became of the dose, whoever changed it.
  const announced = useRef(`${dose.status} ${dose.revision}`);
  useEffect(() => {
    const current = `${dose.status} ${dose.revision}`;
    if (announced.current === current) return;
    announced.current = current;
    const by = isOpen(dose.status) ? '' : `, marked by ${actor}`;
    AccessibilityInfo.announceForAccessibility(`${context}: ${statusLabel(dose.status)}${by}`);
  }, [dose.status, dose.revision, actor, context]);

  function focusRow() {
    if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }

  function cancel() {
    setAsked(null);
    focusRow();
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
      setProblem({ message: "Couldn't save this dose.", retry: { run: retry, revision } });
    }
    setSaving(false);
    setAsked(null);
  }

  function refuse(message: string) {
    setProblem({ message });
    // The row may be about to disappear, taking its message with it.
    AccessibilityInfo.announceForAccessibility(`${context}. ${message}`);
    return onChanged();
  }

  const seen = (revision: number) => ({
    id: dose.id,
    revision,
    scheduledAt: dose.scheduledAt,
    medicine: dose.medicine,
  });

  function mark({ status, revision }: Choice) {
    const retry = () => mark({ status, revision });
    return save(async () => {
      const outcome = await markDose(seen(revision), status, viewerId);
      if (outcome.result === 'failed') throw new Error('not saved');
      if (outcome.result === 'queued') {
        await onQueueChanged();
      } else if (outcome.result === 'recorded') {
        setSaved(outcome.record);
        requestReminderSync();
        await onChanged();
      } else {
        await refuse(REFUSALS.mark[outcome.result]);
      }
      focusRow();
    }, retry);
  }

  function undoRecord(revision: number) {
    return save(
      async () => {
        const outcome = await undoDose(dose.id, revision);
        if (outcome.result === 'failed') throw new Error('not saved');
        if (outcome.result === 'recorded') {
          setSaved(outcome.record);
          // Brings the reminder back.
          requestReminderSync();
          await onChanged();
        } else {
          await refuse(REFUSALS.undo[outcome.result]);
        }
        focusRow();
      },
      () => undoRecord(revision),
    );
  }

  function withdraw() {
    return save(async () => {
      await cancelQueuedMark(seen(dose.revision), own ? viewerId : null);
      requestReminderSync();
      await onQueueChanged();
    }, withdraw);
  }

  function sendNow() {
    return save(async () => {
      await syncReminders();
      await onChanged();
      if ((await queuedFor(viewerId)).has(dose.id)) {
        setProblem({ message: 'Still not sent. Check your connection.' });
      }
    }, sendNow);
  }

  function choose(status: MarkStatus) {
    const choice = { status, revision: dose.revision };
    setProblem(null);
    if (own) mark(choice);
    else setAsked(choice);
  }

  const actions = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } as const;
  const onCard = hero ? { color: onHero } : undefined;
  const food = dose.food && FOOD_NOTES[dose.food];
  const detail = `${dose.doseText}${food ? ` · ${food}` : ''}`;
  const note = (text: string) => (
    <Message tone="muted" style={onCard}>
      {text}
    </Message>
  );

  const body = (
    <>
      <View style={[styles.head, { gap: spacing.md }]}>
        {!hero && <PillArt shape={dose.shape} colour={dose.colour} />}
        <View
          ref={heading}
          accessible
          accessibilityLabel={`${hero ? `${statusLabel(dose.status)}, ` : ''}${time} · ${dose.medicine} · ${detail}`}
          style={styles.words}>
          {hero && (
            <Text style={[typography.overline, { color: onHero }]}>
              {`${dose.status === 'missed' ? 'MISSED' : 'NEXT UP'} · ${time}`}
            </Text>
          )}
          <Text style={[hero ? typography.heading : typography.doseName, { color: hero ? onHero : colors.text }]}>
            {dose.medicine}
          </Text>
          {note(hero ? detail : `${time} · ${detail}`)}
        </View>
        {hero ? (
          <PillArt shape={dose.shape} colour={dose.colour} size={72} />
        ) : (
          <StatusBadge status={dose.status} />
        )}
      </View>

      {!open && (
        <>
          {note(`Marked by ${actor}${dose.actedAt === null ? '' : ` at ${clock(dose.actedAt)}`}`)}
          {undo && (
            <>
              {undo === 'own' && dose.actedAt !== null && note(`You can undo until ${clock(dose.actedAt + UNDO_MS)}.`)}
              <Button
                label={saving ? 'Saving…' : 'Undo'}
                accessibilityLabel={`Undo ${statusLabel(dose.status)} for ${context}`}
                variant="quiet"
                compact
                busy={saving}
                onPress={() => undoRecord(dose.revision)}
              />
            </>
          )}
        </>
      )}

      {queuedAs && (
        <>
          <Message style={onCard}>
            {`Not sent yet. MedApp will record it as ${queuedAs} when you're back online.`}
          </Message>
          <View style={actions}>
            <Button
              label={saving ? 'Saving…' : 'Send now'}
              accessibilityLabel={`Send now for ${context}`}
              compact
              grow
              busy={saving}
              onPress={sendNow}
            />
            <Button
              label="Undo"
              accessibilityLabel={`Undo unsent ${statusLabel(queuedAs)} for ${context}`}
              variant="secondary"
              compact
              disabled={saving}
              onPress={withdraw}
            />
          </View>
        </>
      )}

      {open && !queuedAs && !confirming && (
        <>
          {tooEarly && note(`You can record this from ${clock(dose.scheduledAt - EARLY_MS)}.`)}
          <View style={actions}>
            <Button
              label={saving ? 'Saving…' : 'Taken'}
              accessibilityLabel={`Mark ${context} as taken`}
              variant={hero ? 'onHero' : 'primary'}
              icon="check"
              compact={!hero}
              grow
              busy={saving}
              disabled={tooEarly}
              onPress={() => choose('taken')}
            />
            <Button
              label="Skip"
              accessibilityLabel={`Mark ${context} as skipped`}
              variant={hero ? 'ghost' : 'secondary'}
              compact={!hero}
              disabled={saving || tooEarly}
              onPress={() => choose('skipped')}
            />
            {!own && (
              <Button
                label="Nudge"
                accessibilityLabel={`Nudge ${owner.name} about ${dose.medicine} at ${time}`}
                variant="quiet"
                compact
                disabled={saving}
                onPress={() =>
                  router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } })
                }
              />
            )}
          </View>
        </>
      )}

      {confirming && (
        <ConfirmAction
          title={`Record for ${owner.name}`}
          accent={owner.name}
          message={`Mark ${owner.name}'s ${time} ${dose.medicine} (${dose.doseText}) as ${confirming.status}?`}
          cancelLabel="Cancel"
          confirmLabel={`Mark ${confirming.status}`}
          confirmVariant="primary"
          busyLabel="Saving…"
          busy={saving}
          onCancel={cancel}
          onConfirm={() => mark(confirming)}
        />
      )}

      {problem && (
        <>
          <Message tone="error" style={onCard}>
            {problem.message}
          </Message>
          {problem.retry?.revision === dose.revision && (
            <Button
              label="Try again"
              accessibilityLabel={`Try again for ${context}`}
              variant={hero ? 'ghost' : 'secondary'}
              compact
              disabled={saving}
              onPress={problem.retry.run}
            />
          )}
        </>
      )}
    </>
  );

  if (hero) return <GradientCard style={{ gap: spacing.md }}>{body}</GradientCard>;
  return (
    <Card style={dose.status === 'missed' && { backgroundColor: colors.missedSurface }}>{body}</Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1 },
});
