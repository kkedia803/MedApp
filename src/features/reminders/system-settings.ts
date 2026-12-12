import Constants from 'expo-constants';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking } from 'react-native';

const packageName = () => Constants.expoConfig?.android?.package ?? '';

// Some phones lack a given settings page; the app's own settings page always exists.
async function open(action: string, params?: IntentLauncher.IntentLauncherParams) {
  try {
    await IntentLauncher.startActivityAsync(action, params);
  } catch {
    await Linking.openSettings();
  }
}

export const openNotificationSettings = () =>
  open('android.settings.APP_NOTIFICATION_SETTINGS', {
    extra: { 'android.provider.extra.APP_PACKAGE': packageName() },
  });

export const openExactAlarmSettings = () =>
  open('android.settings.REQUEST_SCHEDULE_EXACT_ALARM', { data: `package:${packageName()}` });

export const openBatterySettings = () =>
  open('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
