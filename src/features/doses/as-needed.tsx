import { useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';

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

import { takenWhenNeeded, undoKind } from './dose-rules';
import { type Dose, recordAsNeeded } from './doses-api';

/** A second one this soon is asked about first. */
export const SOON_MS = 4 * 60 * 60_000;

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
  doses: Dose[];
  now: number;
  /** Reloads the doses. */
  onChanged: () => Promise<void> | void;
};

export function AsNeededList({ medicines, ...shared }: Props) {
  return medicines.map((medicine) => <Row key={medicine.id} medicine={medicine} {...shared} />);
}

const PROBLEMS: Record<string, string> = {
  PT429: 'This was recorded a moment ago.',
  PT409: "This medicine can't be recorded now.",
  PT404: 'This medicine is no longer available.',
};

function Row(props: Omit<Props, 'medicines'> & { medicine: Medicine }) {
  const { medicine, owner, members, viewerId, doses, now, onChanged } = props;
  const { colors, typography, spacing } = useTheme();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  // The same id until it is known to be recorded.
  const pendingId = useRef<string>(undefined);

  const own = owner.userId === viewerId;
  const taken = takenWhenNeeded(doses, medicine.id, owner.timezone, now);
  const last = taken[0];
  const recent = last && now - last.scheduledAt < SOON_MS;
  const undo = last && undoKind(last, viewerId, now);
  const clock = (at: number) => formatTime(timeIn(owner.timezone, at));
  const context = `${own ? '' : `${owner.name}'s `}${medicine.name}`;
  const by = last && members.find((member) => member.userId === last.actedBy)?.name;
  const summary = !last
    ? 'Not taken today'
    : [
        `Last taken today at ${clock(last.scheduledAt)}${last.actedBy === viewerId ? '' : ` by ${by ?? 'a former member'}`}`,
        taken.length > 1 && `${taken.length} times today`,
      ]
        .filter(Boolean)
        .join(' · ');

  async function record() {
    setBusy(true);
    setProblem(undefined);
    pendingId.current ??= newMedicineId();
    try {
      await recordAsNeeded(pendingId.current, medicine.id);
      pendingId.current = undefined;
      AccessibilityInfo.announceForAccessibility(`${context}: recorded as taken`);
      requestReminderSync();
      await onChanged();
    } catch (error) {
      const message =
        PROBLEMS[(error as { code?: string }).code ?? ''] ??
        "Couldn't save. Check your connection and try again.";
      setProblem(message);
      AccessibilityInfo.announceForAccessibility(`${context}. ${message}`);
    }
    setBusy(false);
    setAsking(false);
  }

  async function takeBack(dose: Dose) {
    setBusy(true);
    setProblem(undefined);
    const outcome = await undoDose(dose.id, dose.revision).catch(() => ({ result: 'failed' }));
    if (outcome.result === 'recorded') {
      AccessibilityInfo.announceForAccessibility(`${context}: undone`);
      requestReminderSync();
    } else {
      setProblem(
        outcome.result === 'failed' ? "Couldn't undo. Try again." : 'This can no longer be undone.',
      );
    }
    await onChanged();
    setBusy(false);
  }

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
        <ConfirmAction
          title={own ? 'Take it again?' : `Record for ${owner.name}`}
          accent={own ? 'again?' : owner.name}
          message={
            recent
              ? `${medicine.name} was last taken at ${clock(last.scheduledAt)}. Record another dose now?`
              : `Record ${owner.name}'s ${medicine.name} (${medicine.doseText}) as taken now?`
          }
          cancelLabel="Cancel"
          confirmLabel="Record dose"
          confirmVariant="primary"
          busyLabel="Saving…"
          busy={busy}
          onCancel={() => setAsking(false)}
          onConfirm={record}
        />
      ) : (
        <Button
          label={busy ? 'Saving…' : 'Take now'}
          accessibilityLabel={`Record ${context} as taken now`}
          icon="check"
          compact
          busy={busy}
          onPress={() => (own && !recent ? record() : setAsking(true))}
        />
      )}
      {undo && !asking && (
        <Button
          label="Undo"
          accessibilityLabel={`Undo the last record of ${context}`}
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
