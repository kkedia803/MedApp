import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { language, strings, useLanguage } from '@/i18n';
import { withTimeout } from '@/features/reminders/dose-api';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

// This phone's Expo push token in `push_tokens`, so that the server can reach it.

/** Must match the channel the `send-push` function names. */
export const ALERT_CHANNEL = 'group-alerts';
const STORED = 'medapp.push.token';
/** Tells the server this app lists doses by person, so any alert it gets opens. */
const APP_LEVEL = 2;
/** Sign out does not wait longer than this for the server. */
const REMOVE_WAIT_MS = 5_000;

// A registration still on its way must not undo a removal.
let removals = 0;
let last: Promise<unknown> = Promise.resolve();

function inOrder(task: () => Promise<void>): Promise<void> {
  const next = last.then(task, task);
  last = next.catch(() => {});
  return next;
}

/** Safe to repeat. Fails offline or without Firebase set up; try again later. */
export async function registerPushToken(): Promise<void> {
  const before = removals;
  // Before the token exists, or an alert could arrive with nowhere to show.
  await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
    name: strings().notifications.alertChannel,
    importance: AndroidImportance.HIGH,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  const { data: token } = await Notifications.getExpoPushTokenAsync({
    // Without it the library reads the project from app.json.
    projectId: config.easProjectId || undefined,
  });
  await inOrder(async () => {
    if (before !== removals) return;
    // Saved first, so that sign out can remove it even if the reply is lost.
    await AsyncStorage.setItem(STORED, token);
    const { error } = await withTimeout((signal) =>
      supabase
        .rpc('register_push_token', {
          p_token: token,
          p_language: language(),
          p_app_level: APP_LEVEL,
        })
        .abortSignal(signal),
    );
    if (error) throw error;
  });
}

/**
 * Before signing out, while the session still allows it. Never fails: offline, the
 * token stays until someone signs in on this phone again.
 */
export async function removePushToken(): Promise<void> {
  removals += 1;
  const removal = inOrder(async () => {
    const token = await AsyncStorage.getItem(STORED);
    if (!token) return;
    const { error } = await withTimeout((signal) =>
      supabase.from('push_tokens').delete().eq('token', token).abortSignal(signal),
    );
    if (!error) await AsyncStorage.removeItem(STORED);
  }).catch(() => {});

  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    removal,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, REMOVE_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}

/** Registers on sign in and again on each return to the app. */
export function usePushRegistration(userId: string | undefined): void {
  // The server writes alerts in this phone's language, so a change registers again.
  const current = useLanguage();
  useEffect(() => {
    if (!userId) return;
    const register = () => {
      registerPushToken().catch((error: unknown) => {
        if (__DEV__) console.log('Push registration failed:', error);
      });
    };
    register();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') register();
    });
    return () => appState.remove();
  }, [userId, current]);
}
