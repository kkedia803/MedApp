import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';

import { useReminders } from '../reminder-provider';
import { SetupPrompt } from '../setup-prompt';
import { SetupScreen } from '../setup-screen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-localization', () => ({ getCalendars: () => [] }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../reminder-provider', () => ({ useReminders: jest.fn() }));

const permission = jest.mocked(Notifications.getPermissionsAsync);
const answer = (granted: boolean, canAskAgain: boolean) =>
  ({ granted, canAskAgain }) as Notifications.NotificationPermissionsStatus;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  permission.mockResolvedValue(answer(false, true));
});

describe('Set up reminders', () => {
  it('asks for notifications, then explains exact alarms and battery', async () => {
    jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue(answer(true, true));
    await render(<SetupScreen />);

    await fireEvent.press(await screen.findByText('Allow notifications'));
    expect(await screen.findByText('Notifications allowed')).toBeTruthy();
    // Android 13 shows no prompt until a channel exists.
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Continue'));

    expect(screen.getByText('2 of 3 · Exact alarms')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open settings'));
    expect(IntentLauncher.startActivityAsync).toHaveBeenLastCalledWith(
      'android.settings.REQUEST_SCHEDULE_EXACT_ALARM',
      expect.anything(),
    );
    await fireEvent.press(screen.getByText('Continue'));

    expect(screen.getByText('3 of 3 · Battery optimisation')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open settings'));
    expect(IntentLauncher.startActivityAsync).toHaveBeenLastCalledWith(
      'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
      undefined,
    );
    await fireEvent.press(screen.getByText('Done'));
    expect(router.back).toHaveBeenCalled();
  });

  it('shows whether exact alarms are allowed, and checks again on return', async () => {
    const listen = jest.mocked(AppState.addEventListener);
    const exact = jest.mocked(Notifications.getExactAlarmPermissionsAsync);
    await render(<SetupScreen />);
    await fireEvent.press(await screen.findByText('Skip for now'));
    expect(await screen.findByText('Exact alarms not allowed')).toBeTruthy();

    exact.mockResolvedValueOnce({ granted: true } as Notifications.PermissionResponse);
    await act(async () => listen.mock.calls.forEach(([, listener]) => listener('active')));

    expect(screen.getByText('Exact alarms allowed')).toBeTruthy();
  });

  it('can be skipped without asking for anything', async () => {
    await render(<SetupScreen />);

    await fireEvent.press(await screen.findByText('Skip for now'));
    await fireEvent.press(screen.getByText('Skip for now'));
    await fireEvent.press(screen.getByText('Skip for now'));

    expect(router.back).toHaveBeenCalled();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(IntentLauncher.startActivityAsync).not.toHaveBeenCalled();
  });

  it('offers settings when notifications are blocked', async () => {
    permission.mockResolvedValue(answer(false, false));
    await render(<SetupScreen />);

    expect(await screen.findByText('Notifications blocked')).toBeTruthy();
    expect(screen.queryByText('Allow notifications')).toBeNull();
  });
});

describe('setup prompt', () => {
  it('is not offered without an upcoming dose', async () => {
    jest.mocked(useReminders).mockReturnValue({ upcoming: false });
    await render(<SetupPrompt />);

    expect(screen.queryByText('Set up reminders')).toBeNull();
  });

  it('is offered once: Later dismisses it for good', async () => {
    jest.mocked(useReminders).mockReturnValue({ upcoming: true });
    const first = await render(<SetupPrompt />);
    await fireEvent.press(await screen.findByText('Later'));
    expect(screen.queryByText('Later')).toBeNull();
    await first.unmount();

    await render(<SetupPrompt />);

    expect(screen.queryByText('Later')).toBeNull();
  });
});
