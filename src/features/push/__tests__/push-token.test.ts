import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { supabase } from '@/lib/supabase';

import { registerPushToken, removePushToken } from '../push-token';

jest.unmock('@/features/push/push-token');
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

const TOKEN = 'ExponentPushToken[made-up]';
const rpc = jest.mocked(supabase.rpc);
const from = jest.mocked(supabase.from);
const getToken = jest.mocked(Notifications.getExpoPushTokenAsync);

// What the two Supabase calls answer.
const reply = (error: unknown = null) => ({ abortSignal: jest.fn(async () => ({ error })) });
const eq = jest.fn();

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  rpc.mockReturnValue(reply() as never);
  eq.mockReturnValue(reply());
  from.mockReturnValue({ delete: () => ({ eq }) } as never);
  getToken.mockResolvedValue({ type: 'expo', data: TOKEN });
});

it('registers this phone, with a channel for alerts to show on', async () => {
  await registerPushToken();

  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
    'group-alerts',
    expect.anything(),
  );
  expect(rpc).toHaveBeenCalledWith('register_push_token', {
    p_token: TOKEN,
    p_language: 'en',
    // Says it lists doses by person.
    p_app_level: 2,
  });
});

it('reports a registration the server refused', async () => {
  rpc.mockReturnValue(reply(new Error('offline')) as never);

  await expect(registerPushToken()).rejects.toThrow('offline');
});

it('removes the registered token on sign out', async () => {
  await registerPushToken();

  await removePushToken();

  expect(from).toHaveBeenCalledWith('push_tokens');
  expect(eq).toHaveBeenCalledWith('token', TOKEN);

  await removePushToken();
  expect(eq).toHaveBeenCalledTimes(1);
});

it('lets sign out go on when the server cannot be reached', async () => {
  await registerPushToken();
  eq.mockImplementation(() => {
    throw new Error('offline');
  });

  await expect(removePushToken()).resolves.toBeUndefined();
});

it('does not register again after a sign out that overtook it', async () => {
  let finish: (token: { type: 'expo'; data: string }) => void = () => {};
  getToken.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const registering = registerPushToken();

  await removePushToken();
  finish({ type: 'expo', data: TOKEN });
  await registering;

  expect(rpc).not.toHaveBeenCalled();
});
