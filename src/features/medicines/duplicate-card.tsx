import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmAction } from '@/components/confirm-action';
import { Message } from '@/components/message';
import { requestReminderSync } from '@/features/reminders/events';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { shortSchedule, todayIn } from './date-time';
import { firstDuplicate, markDifferent, pairKey, readDifferent } from './duplicates';
import { type Medicine, stopMedicine } from './medicines-api';
import { stockNotes } from './stock';

type Props = {
  viewerId: string;
  /** Your own active medicines. */
  medicines: Medicine[];
  onChanged: () => void;
};

/** "These look the same": keep one of two, or say they are different. */
export function DuplicateCard({ viewerId, medicines, onChanged }: Props) {
  const t = useStrings();
  const { typography, spacing, colors } = useTheme();
  const [different, setDifferent] = useState<Set<string>>();
  const [keeping, setKeeping] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    // Unreadable: rather ask again than hide a double reminder.
    readDifferent(viewerId)
      .catch(() => new Set<string>())
      .then((stored) => {
        if (active) setDifferent(stored);
      });
    return () => {
      active = false;
    };
  }, [viewerId]);

  const pair = different && firstDuplicate(medicines, different);
  if (!pair) return null;
  const kept = pair.find((medicine) => medicine.id === keeping);
  const other = kept && pair.find((medicine) => medicine !== kept);

  const describe = (medicine: Medicine) =>
    [
      medicine.doseText,
      shortSchedule(medicine.schedules, medicine),
      ...stockNotes(medicine, todayIn('UTC')).map((note) => note.text),
    ]
      .filter(Boolean)
      .join(' · ');

  async function stop(id: string) {
    setBusy(true);
    setFailed(false);
    try {
      await stopMedicine(id);
      requestReminderSync();
      AccessibilityInfo.announceForAccessibility(t.form.announceStopped);
      setKeeping(undefined);
      onChanged();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  async function differ(a: string, b: string) {
    const key = pairKey(a, b);
    setDifferent((all) => new Set([...(all ?? []), key]));
    // Failing to remember only asks again next time.
    await markDifferent(viewerId, key).catch(() => {});
  }

  return (
    <Card>
      <Message style={typography.doseName}>{t.medicines.sameTitle}</Message>
      <Message tone="muted">{t.medicines.sameBody}</Message>
      {pair.map((medicine) => (
        <View
          key={medicine.id}
          style={[styles.one, { gap: spacing.sm, borderColor: colors.hairline }]}>
          <Message style={typography.label}>{medicine.name}</Message>
          <Message style={typography.caption}>{describe(medicine)}</Message>
          <Button
            label={t.medicines.keepThis}
            accessibilityLabel={t.medicines.keepLabel(medicine.name, describe(medicine))}
            variant="quiet"
            compact
            onPress={() => setKeeping(medicine.id)}
          />
        </View>
      ))}
      <Button
        label={t.medicines.different}
        variant="link"
        compact
        onPress={() => differ(pair[0].id, pair[1].id)}
      />
      {kept && other && (
        <ConfirmAction
          title={t.medicines.stopOtherTitle}
          message={t.medicines.stopOtherBody(describe(kept), describe(other))}
          cancelLabel={t.common.cancel}
          confirmLabel={t.medicines.stopOther}
          confirmVariant="primary"
          busyLabel={t.form.stopping}
          busy={busy}
          error={failed ? t.form.stopFailed : undefined}
          onCancel={() => {
            setKeeping(undefined);
            setFailed(false);
          }}
          onConfirm={() => stop(other.id)}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({ one: { borderTopWidth: 1, paddingTop: 8 } });
