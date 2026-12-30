import { router } from 'expo-router';
import { useRef } from 'react';
import { AccessibilityInfo, type HostInstance, StyleSheet, Text, View } from 'react-native';

import { useSideBySide } from '@/components/use-large-text';
import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { PillArt } from '@/components/pill-art';
import { foodNote } from '@/features/medicines/look';
import { useTheme } from '@/theme/use-theme';

import { ConfirmRecord } from './confirm-record';
import { type DoseActionInput, useDoseActions } from './dose-actions';
import { EARLY_MS, UNDO_MS } from './dose-rules';
import { StatusBadge } from './status-badge';

/** One dose in the day sheet: what it is, its status, and what the viewer can do about it. */
export function DoseRow(props: DoseActionInput) {
  const side = useSideBySide();
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const heading = useRef<HostInstance>(null);
  const actions = useDoseActions({
    ...props,
    onSettled: () => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    },
  });
  const { dose, own, open, queuedAs, confirming, saving, problem, time, clock, context } = actions;
  const { tooEarly, undo, canEdit } = actions;
  const { owner } = props;

  const food = foodNote(dose.food);
  const detail = `${dose.doseText}${food ? ` · ${food}` : ''}`;
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } as const;

  return (
    <Card
      style={{
        backgroundColor: dose.status === 'missed' ? colors.missedSurface : colors.soft,
        borderColor: 'transparent',
        elevation: 0,
      }}>
      <View style={[styles.head, { gap: spacing.md }, side.row]}>
        <PillArt shape={dose.shape} colour={dose.colour} />
        <View
          ref={heading}
          accessible
          accessibilityLabel={`${time} · ${dose.medicine} · ${detail}`}
          style={[styles.words, side.words]}>
          <Text style={[typography.doseName, { color: colors.text }]}>{dose.medicine}</Text>
          <Message tone="muted">{`${time} · ${detail}`}</Message>
          {!open && (
            <Message tone="muted">
              {t.dose.markedBy(actions.actor, dose.actedAt === null ? null : clock(dose.actedAt))}
            </Message>
          )}
        </View>
        <StatusBadge status={dose.status} />
      </View>

      {!open && undo && (
        <>
          {undo === 'own' && dose.actedAt !== null && (
            <Message tone="muted">{t.dose.undoUntil(clock(dose.actedAt + UNDO_MS))}</Message>
          )}
          <Button
            label={saving ? t.common.saving : t.common.undo}
            accessibilityLabel={t.dose.undoLabel(dose.status, context)}
            variant="secondary"
            compact
            busy={saving}
            onPress={() => actions.undoRecord()}
          />
        </>
      )}

      {queuedAs && (
        <>
          <Message>{t.dose.queued(queuedAs)}</Message>
          <View style={row}>
            <Button
              label={saving ? t.common.saving : t.dose.sendNow}
              accessibilityLabel={t.dose.sendNowLabel(context)}
              compact
              grow
              busy={saving}
              onPress={actions.sendNow}
            />
            <Button
              label={t.common.undo}
              accessibilityLabel={t.dose.undoUnsentLabel(queuedAs, context)}
              variant="secondary"
              compact
              disabled={saving}
              onPress={actions.withdraw}
            />
          </View>
        </>
      )}

      {open && !queuedAs && !confirming && !canEdit && !own && (
        <Button
          label={t.dose.nudge}
          accessibilityLabel={t.dose.nudgeAbout(owner.name, dose.medicine, time)}
          variant="quiet"
          compact
          onPress={() =>
            router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } })
          }
        />
      )}

      {open && !queuedAs && !confirming && canEdit && (
        <>
          {tooEarly && <Message tone="muted">{t.dose.tooEarly(clock(dose.scheduledAt - EARLY_MS))}</Message>}
          <View style={row}>
            <Button
              label={saving ? t.common.saving : t.dose.taken}
              accessibilityLabel={t.dose.takenLabel(context)}
              icon="check"
              compact
              grow
              busy={saving}
              disabled={tooEarly}
              onPress={() => actions.choose('taken')}
            />
            <Button
              label={t.dose.skip}
              accessibilityLabel={t.dose.skipLabel(context)}
              variant="secondary"
              compact
              grow
              disabled={saving || tooEarly}
              onPress={() => actions.choose('skipped')}
            />
            {!own && (
              <Button
                label={t.dose.nudge}
                accessibilityLabel={t.dose.nudgeAbout(owner.name, dose.medicine, time)}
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

      <ConfirmRecord actions={actions} owner={owner} />

      {problem && (
        <>
          <Message tone="error">{problem.message}</Message>
          {problem.retry?.revision === dose.revision && (
            <Button
              label={t.common.tryAgain}
              accessibilityLabel={t.dose.tryAgainFor(context)}
              variant="secondary"
              compact
              disabled={saving}
              onPress={problem.retry.run}
            />
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1 },
});
