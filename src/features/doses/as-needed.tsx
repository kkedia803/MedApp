import { useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { strings, useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmAction } from '@/components/confirm-action';
import { Message } from '@/components/message';
import { PillArt } from '@/components/pill-art';
import type { Member } from '@/features/groups/groups-api';
import { formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { type Medicine, newMedicineId } from '@/features/medicines/medicines-api';
import { undoDose } from '@/features/reminders/engine';
import { requestReminderSync } from '@/features/reminders/events';
import { useTheme } from '@/theme/use-theme';

import { takenWhenNeeded, takenWithin, undoKind } from './dose-rules';
import { type Dose, recordAsNeeded } from './doses-api';

/** A second one this soon is asked about first. */
export const SOON_MS = 4 * 60 * 60_000;
/** How long a tap after a lost reply counts as the same dose. */
export const RETRY_MS = 2 * 60_000;
/** The time of a tap; `now` is only brought up to date every few seconds. */
const tapTime = () => Date.now();

/** A member's medicines that are taken only when needed, today. */
export function asNeededToday(medicines: Medicine[], member: Member, now: number): Medicine[] {
  const today = todayIn(member.timezone, new Date(now));
  return medicines.filter(
    (medicine) =>
      medicine.forUserId === member.userId &&
      medicine.repeatKind === 'as_needed' &&
      medicine.active &&
      medicine.startDate <= today &&
      (medicine.endDate === null || medicine.endDate >= today),
  );
}

type Props = {
  /** Already filtered with asNeededToday. */
  medicines: Medicine[];
  owner: Member;
  members: Member[];
  viewerId: string;
  /** False for someone who may only view. */
  canEdit?: boolean;
  doses: Dose[];
  now: number;
  /** Reloads the doses. */
  onChanged: () => Promise<void> | void;
};

export function AsNeededList({ medicines, ...shared }: Props) {
  return medicines.map((medicine) => <Row key={medicine.id} medicine={medicine} {...shared} />);
}

function problemText(code: string | undefined, details?: string): string {
  const { asNeeded } = strings();
  if (details === 'view-only') return asNeeded.viewOnly;
  if (code === 'PT429') return asNeeded.justNow;
  if (code === 'PT409') return asNeeded.cannot;
  if (code === 'PT404') return asNeeded.unavailable;
  return asNeeded.saveFailed;
}

export type AsNeededInput = Omit<Props, 'medicines'> & { medicine: Medicine };

/** Recording and undoing one as-needed medicine, and what to say about it. */
export function useAsNeeded(input: AsNeededInput) {
  const { medicine, owner, members, viewerId, doses, now, onChanged, canEdit = true } = input;
  const t = useStrings();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  // A record whose reply was lost: its id is used again only for a short while.
  const pending = useRef<{ id: string; at: number }>(undefined);

  const own = owner.userId === viewerId;
  const taken = takenWhenNeeded(doses, medicine.id, owner.timezone, now);
  const last = taken[0];
  const recentAt = takenWithin(doses, medicine.id, now, SOON_MS);
  const undo = canEdit && last ? undoKind(last, viewerId, now) : null;
  const clock = (at: number) => formatTime(timeIn(owner.timezone, at));
  const context = t.asNeeded.context(own ? null : owner.name, medicine.name);
  const by = last && members.find((member) => member.userId === last.actedBy)?.name;
  const summary = !last
    ? t.asNeeded.notToday
    : [
        t.asNeeded.lastToday(
          clock(last.scheduledAt),
          last.actedBy === viewerId ? null : (by ?? t.common.someoneElse),
        ),
        taken.length > 1 && t.asNeeded.timesToday(taken.length),
      ]
        .filter(Boolean)
        .join(' · ');

  async function record() {
    setBusy(true);
    setProblem(undefined);
    const earlier = pending.current;
    // Not once that dose shows, or later on: then this tap is another dose.
    if (
      !earlier ||
      tapTime() - earlier.at > RETRY_MS ||
      doses.some((dose) => dose.id === earlier.id)
    ) {
      pending.current = { id: newMedicineId(), at: tapTime() };
    }
    try {
      await recordAsNeeded(pending.current!.id, medicine.id);
      pending.current = undefined;
      AccessibilityInfo.announceForAccessibility(t.asNeeded.announceTaken(context));
      requestReminderSync();
      await onChanged();
    } catch (error) {
      const { code, details } = error as { code?: string; details?: string };
      const message = problemText(code, details);
      setProblem(message);
      AccessibilityInfo.announceForAccessibility(`${context}. ${message}`);
      // It may have been recorded all the same: show it.
      await onChanged();
    }
    setBusy(false);
    setAsking(false);
  }

  async function takeBack(dose: Dose) {
    setBusy(true);
    setProblem(undefined);
    const outcome = await undoDose(dose.id, dose.revision).catch(() => ({ result: 'failed' }));
    if (outcome.result === 'recorded') {
      AccessibilityInfo.announceForAccessibility(t.asNeeded.announceUndone(context));
      requestReminderSync();
    } else {
      setProblem(
        outcome.result === 'failed' ? t.asNeeded.undoFailed : t.asNeeded.undoTooLate,
      );
    }
    await onChanged();
    setBusy(false);
  }

  const confirmation = asking && (
    <ConfirmAction
      title={own ? t.asNeeded.againTitle : t.dose.recordFor(owner.name)}
      accent={own ? t.asNeeded.againAccent : owner.name}
      message={
        recentAt !== undefined
          ? t.asNeeded.againMessage(medicine.name, clock(recentAt))
          : t.asNeeded.forMessage(owner.name, medicine.name, medicine.doseText)
      }
      cancelLabel={t.common.cancel}
      confirmLabel={t.asNeeded.record}
      confirmVariant="primary"
      busyLabel={t.common.saving}
      busy={busy}
      onCancel={() => setAsking(false)}
      onConfirm={record}
    />
  );

  return {
    canEdit,
    busy,
    asking,
    problem,
    last,
    undo,
    context,
    summary,
    confirmation,
    /** Asks first for someone else, or when it was taken a short while ago. */
    takeNow: () => (own && recentAt === undefined ? record() : setAsking(true)),
    takeBack,
  };
}

function Row(input: AsNeededInput) {
  const { medicine } = input;
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const { canEdit, busy, asking, problem, last, undo, context, summary, confirmation, takeNow, takeBack } =
    useAsNeeded(input);

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <PillArt shape={medicine.shape} colour={medicine.colour} />
        <View style={{ flex: 1 }}>
          <Message style={[typography.doseName, { color: colors.text }]}>{medicine.name}</Message>
          <Message tone="muted">{medicine.doseText}</Message>
          <Message tone="muted" style={typography.caption}>
            {summary}
          </Message>
        </View>
      </View>
      {asking ? (
        confirmation
      ) : canEdit ? (
        <Button
          label={busy ? t.common.saving : t.asNeeded.takeNow}
          accessibilityLabel={t.asNeeded.takeNowLabel(context)}
          icon="check"
          compact
          busy={busy}
          onPress={takeNow}
        />
      ) : null}
      {undo && !asking && (
        <Button
          label={t.common.undo}
          accessibilityLabel={t.asNeeded.undoLabel(context)}
          variant="quiet"
          compact
          disabled={busy}
          onPress={() => takeBack(last)}
        />
      )}
      {problem && <Message tone="error">{problem}</Message>}
    </Card>
  );
}
