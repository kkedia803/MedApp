import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { strings, useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Rise } from '@/components/motion';
import { Orb } from '@/components/orb';
import { SectionHeading } from '@/components/section-heading';
import { closeModal } from '@/features/groups/close-modal';
import { useTheme } from '@/theme/use-theme';

import { requestReminderSync } from './events';
import {
  openBatterySettings,
  openExactAlarmSettings,
  openNotificationSettings,
} from './system-settings';
import { useExactAlarms, useNotificationPermission } from './use-notification-permission';

const ICONS = ['notifications_active', 'alarm', 'battery_charging_full'] as const;

const close = () => closeModal('/settings');

/** Three optional steps. Opening a settings page never counts as allowing something. */
export function SetupScreen() {
  const t = useStrings();
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const { permission, request } = useNotificationPermission();
  const exactAlarms = useExactAlarms();
  const { colors, spacing } = useTheme();

  useEffect(() => {
    if (step > 0) {
      const words = strings().reminders;
      AccessibilityInfo.announceForAccessibility(words.announceStep(step + 1, words.steps[step]));
    }
  }, [step]);

  function run(action: () => Promise<unknown>) {
    setFailed(false);
    action().catch(() => setFailed(true));
  }

  const next = () => {
    setFailed(false);
    setStep((current) => current + 1);
  };
  const finish = () => {
    // Allowing exact alarms only affects reminders scheduled from now on.
    requestReminderSync();
    close();
  };
  const skip = (onPress: () => void) => (
    <Button label={t.reminders.skip} variant="link" compact onPress={onPress} />
  );

  return (
    <ModalFrame title={t.reminders.setUp} accent={t.reminders.setUpAccent} onClose={finish}>
      <View style={[styles.progress, { gap: spacing.sm }]}>
        {t.reminders.steps.map((name, index) => (
          <View
            key={name}
            style={[styles.segment, { backgroundColor: index <= step ? colors.primary : colors.soft }]}
          />
        ))}
      </View>
      <Rise key={step}>
        <Orb icon={ICONS[step]} />
      </Rise>
      <SectionHeading>{t.reminders.stepOf(step + 1, t.reminders.steps[step])}</SectionHeading>

      {step === 0 && (
        <>
          <Message>{t.reminders.allowShow}</Message>
          {permission === 'checking' && <Message tone="muted">{t.reminders.checking}</Message>}
          {permission === 'granted' && (
            <>
              <Message>{t.reminders.allowed}</Message>
              <Button label={t.common.continue} onPress={next} />
            </>
          )}
          {permission === 'undecided' && (
            <>
              <Button label={t.reminders.allow} onPress={() => run(request)} />
              {skip(next)}
            </>
          )}
          {permission === 'denied' && (
            <>
              <Message tone="error">{t.reminders.blocked}</Message>
              <Button label={t.reminders.openSettings} onPress={() => run(openNotificationSettings)} />
              {skip(next)}
            </>
          )}
        </>
      )}

      {step === 1 && (
        <>
          <Message>{t.reminders.exactWhy}</Message>
          {exactAlarms === 'checking' && <Message tone="muted">{t.reminders.checking}</Message>}
          {exactAlarms === 'allowed' && <Message>{t.reminders.exactAllowed}</Message>}
          {exactAlarms === 'not-allowed' && <Message>{t.reminders.exactNotAllowed}</Message>}
          <Button label={t.reminders.openSettings} onPress={() => run(openExactAlarmSettings)} />
          <Button label={t.common.continue} variant="secondary" onPress={next} />
          {skip(next)}
        </>
      )}

      {step === 2 && (
        <>
          <Message>{t.reminders.batteryWhy}</Message>
          <Message>{t.reminders.batteryHow}</Message>
          <Button label={t.reminders.openSettings} onPress={() => run(openBatterySettings)} />
          <Button label={t.common.done} variant="secondary" onPress={finish} />
          {skip(finish)}
        </>
      )}

      {failed && <Message tone="error">{t.reminders.didNotWork}</Message>}
    </ModalFrame>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row' },
  segment: { flex: 1, height: 6, borderRadius: 3 },
});
