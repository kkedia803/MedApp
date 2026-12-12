import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { setUpNotifications } from './notifications';

export type Permission = 'checking' | 'granted' | 'undecided' | 'denied';

// Not the status: Android 13 reports "denied" before the person has ever been asked.
const toPermission = ({ granted, canAskAgain }: { granted: boolean; canAskAgain: boolean }) =>
  granted ? 'granted' : canAskAgain ? 'undecided' : 'denied';

/** The notification permission, checked again on returning from system settings. */
export function useNotificationPermission() {
  const [permission, setPermission] = useState<Permission>('checking');

  useEffect(() => {
    let active = true;
    const check = () => {
      Notifications.getPermissionsAsync().then(
        (result) => active && setPermission(toPermission(result)),
        () => active && setPermission('undecided'),
      );
    };
    check();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      appState.remove();
    };
  }, []);

  const request = useCallback(async () => {
    // Android 13 only shows the prompt once a channel exists.
    await setUpNotifications();
    setPermission(toPermission(await Notifications.requestPermissionsAsync()));
  }, []);

  return { permission, request };
}

export type ExactAlarms = 'checking' | 'allowed' | 'not-allowed' | 'unknown';

/** Whether exact alarms are allowed, checked again on returning from system settings. */
export function useExactAlarms(): ExactAlarms {
  const [exactAlarms, setExactAlarms] = useState<ExactAlarms>('checking');

  useEffect(() => {
    let active = true;
    const check = () => {
      Notifications.getExactAlarmPermissionsAsync().then(
        ({ granted }) => active && setExactAlarms(granted ? 'allowed' : 'not-allowed'),
        () => active && setExactAlarms('unknown'),
      );
    };
    check();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      appState.remove();
    };
  }, []);

  return exactAlarms;
}
