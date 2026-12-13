import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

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

const STEPS = ['Notifications', 'Exact alarms', 'Battery optimisation'] as const;
const ICONS = ['notifications_active', 'alarm', 'battery_charging_full'] as const;

const close = () => closeModal('/settings');

/** Three optional steps. Opening a settings page never counts as allowing something. */
export function SetupScreen() {
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const { permission, request } = useNotificationPermission();
  const exactAlarms = useExactAlarms();
  const { colors, spacing } = useTheme();

  useEffect(() => {
    if (step > 0) {
      AccessibilityInfo.announceForAccessibility(`${step + 1} of 3, ${STEPS[step]}`);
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
    <Button label="Skip for now" variant="link" compact onPress={onPress} />
  );

  return (
    <ModalFrame title="Set up reminders" accent="reminders" onClose={finish}>
      <View style={[styles.progress, { gap: spacing.sm }]}>
        {STEPS.map((name, index) => (
          <View
            key={name}
            style={[styles.segment, { backgroundColor: index <= step ? colors.primary : colors.soft }]}
          />
        ))}
      </View>
      <Rise key={step}>
        <Orb icon={ICONS[step]} />
      </Rise>
      <SectionHeading>{`${step + 1} of 3 · ${STEPS[step]}`}</SectionHeading>

      {step === 0 && (
        <>
          <Message>Allow MedApp to show reminders on this phone.</Message>
          {permission === 'checking' && <Message tone="muted">Checking…</Message>}
          {permission === 'granted' && (
            <>
              <Message>Notifications allowed</Message>
              <Button label="Continue" onPress={next} />
            </>
          )}
          {permission === 'undecided' && (
            <>
              <Button label="Allow notifications" onPress={() => run(request)} />
              {skip(next)}
            </>
          )}
          {permission === 'denied' && (
            <>
              <Message tone="error">Notifications blocked</Message>
              <Button label="Open settings" onPress={() => run(openNotificationSettings)} />
              {skip(next)}
            </>
          )}
        </>
      )}

      {step === 1 && (
        <>
          <Message>Allow exact alarms to help reminders arrive at the scheduled time.</Message>
          {exactAlarms === 'checking' && <Message tone="muted">Checking…</Message>}
          {exactAlarms === 'allowed' && <Message>Exact alarms allowed</Message>}
          {exactAlarms === 'not-allowed' && <Message>Exact alarms not allowed</Message>}
          <Button label="Open settings" onPress={() => run(openExactAlarmSettings)} />
          <Button label="Continue" variant="secondary" onPress={next} />
          {skip(next)}
        </>
      )}

      {step === 2 && (
        <>
          <Message>Allow MedApp to run in the background so reminders can arrive on time.</Message>
          <Message>In the list, find MedApp and turn off battery optimisation for it.</Message>
          <Button label="Open settings" onPress={() => run(openBatterySettings)} />
          <Button label="Done" variant="secondary" onPress={finish} />
          {skip(finish)}
        </>
      )}

      {failed && <Message tone="error">{"That didn't work. Try again."}</Message>}
    </ModalFrame>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row' },
  segment: { flex: 1, height: 6, borderRadius: 3 },
});
