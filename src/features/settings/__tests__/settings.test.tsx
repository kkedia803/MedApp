import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import { useAuth } from '@/features/auth/auth-provider';
import { readDeletionMarker } from '@/features/auth/deletion-marker';
import { fetchCare } from '@/features/permissions/permissions-api';
import { fetchGroups, fetchMemberships, type Member } from '@/features/groups/groups-api';
import { activeGroupKey } from '@/features/groups/groups-provider';
import { forgetReminders, setReminders } from '@/features/reminders/engine';
import { areRemindersOff } from '@/features/reminders/store';

import { accountExists, deleteAccount } from '../account-api';
import { forgetDeletedAccount } from '../forget-account';
import { inGroup } from '../../../../jest/people';

// The real routes and settings screens, signed in as Rin.

jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));
jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/auth/auth-provider', () => {
  const auth = {
    status: 'ready',
    profile: { id: 'rin', display_name: 'Rin', phone: '+10000000001', timezone: 'UTC' },
    signOut: jest.fn(async () => {}),
    saveProfile: jest.fn(async () => {}),
  };
  return { AuthProvider: ({ children }: { children: ReactNode }) => children, useAuth: () => auth };
});
jest.mock('@/features/doses/live-doses', () => ({ watchDoses: () => () => {} }));
jest.mock('@/features/doses/doses-api', () => ({ fetchDoses: jest.fn(async () => []) }));
jest.mock('@/features/reminders/engine', () => {
  const store = jest.requireActual<typeof import('@/features/reminders/store')>(
    '@/features/reminders/store',
  );
  return {
    clearReminders: jest.fn(async () => {}),
    handleResponse: jest.fn(async () => {}),
    syncReminders: jest.fn(async () => null),
    forgetReminders: jest.fn(async () => {}),
    setReminders: jest.fn((userId: string, on: boolean) => store.setRemindersOff(userId, !on)),
  };
});
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(async () => ({ editors: ['ari', 'bea'], editable: ['ari', 'bea'] })),
  setCanEdit: jest.fn(),
}));
jest.mock('@/features/groups/groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMemberships: jest.fn(),
}));
jest.mock('../account-api', () => ({ deleteAccount: jest.fn(), accountExists: jest.fn() }));

const rin: Member = { userId: 'rin', name: 'Rin', isAdmin: true, timezone: 'UTC' };
// One object for the whole file, as the mock above makes it.
let auth: ReturnType<typeof useAuth>;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(deleteAccount).mockReset().mockResolvedValue();
  await AsyncStorage.clear();
  jest.mocked(accountExists).mockReset().mockRejectedValue(new Error('offline'));
  auth = useAuth();
  jest.mocked(fetchGroups).mockResolvedValue([{ id: 'fern', name: 'Fern family' }]);
  jest.mocked(fetchMemberships).mockResolvedValue(inGroup('fern', [rin]));
});

const press = async (text: string) => fireEvent.press(await screen.findByText(text));
const open = () => renderRouter('./app', { initialUrl: '/settings' });

describe('edit profile', () => {
  it('opens the profile form filled in, saves and returns', async () => {
    const router = await open();
    await press('Edit profile');
    expect((await screen.findByLabelText('Name')).props.value).toBe('Rin');
    expect(screen.getByLabelText('Phone (optional)').props.value).toBe('+10000000001');

    await fireEvent.changeText(screen.getByLabelText('Name'), 'Rin Test');
    await press('Save profile');

    await waitFor(() => expect(router.getPathname()).toBe('/settings'));
    expect(auth.saveProfile).toHaveBeenCalledWith({
      display_name: 'Rin Test',
      phone: '+10000000001',
      timezone: 'UTC',
    });
  });

  it('asks before discarding a change', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const router = await open();
    await press('Edit profile');
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Someone else');

    await fireEvent.press(screen.getByLabelText('Close'));

    expect(alert).toHaveBeenCalledWith('Discard your changes?', undefined, expect.anything());
    expect(router.getPathname()).toBe('/edit-profile');
    alert.mockRestore();
  });
});

describe('reminders', () => {
  const toggle = () => screen.findByRole('checkbox', { name: 'Reminders on this phone' });

  it('are on until turned off, and turning them on opens setup', async () => {
    const router = await open();
    expect(await toggle()).toBeChecked();

    await fireEvent.press(await toggle());

    expect(setReminders).toHaveBeenLastCalledWith('rin', false);
    expect(await toggle()).not.toBeChecked();
    expect(await areRemindersOff('rin')).toBe(true);
    expect(router.getPathname()).toBe('/settings');

    await fireEvent.press(await toggle());

    await waitFor(() => expect(router.getPathname()).toBe('/reminders/setup'));
    expect(await areRemindersOff('rin')).toBe(false);
  });

  it('keep the saved value and offer a retry when the choice cannot be saved', async () => {
    jest.mocked(setReminders).mockRejectedValueOnce(new Error('full'));
    await open();

    await fireEvent.press(await toggle());

    expect(await screen.findByText("Couldn't save this setting.")).toBeTruthy();
    expect(await toggle()).toBeChecked();
    await press('Try again');
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Reminders on this phone' })).not.toBeChecked(),
    );
  });
});

describe('people and sharing', () => {
  it('has its own section, saying how many groups and who may edit', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(inGroup('fern', [rin, { ...rin, userId: 'ari', name: 'Ari' }]));
    jest.mocked(fetchCare).mockResolvedValue({ editors: ['ari'], editable: [] });
    const router = await open();

    expect(await screen.findByLabelText('Groups, You are in 1 group')).toBeTruthy();
    expect(await screen.findByLabelText('Who can edit my medicines, Ari')).toBeTruthy();
    // Leaving a group is on the group's own screen now.
    expect(screen.queryByText('Leave Fern family')).toBeNull();

    await press('Groups');
    await waitFor(() => expect(router.getPathname()).toBe('/groups'));
  });

  it('says so when only you can', async () => {
    jest.mocked(fetchCare).mockResolvedValue({ editors: [], editable: [] });
    const router = await open();

    await fireEvent.press(await screen.findByLabelText('Who can edit my medicines, Only you'));

    await waitFor(() => expect(router.getPathname()).toBe('/people'));
  });
});

describe('delete account', () => {
  it('asks first', async () => {
    await open();

    await press('Delete account');
    expect(screen.getByText(/This can't be undone\./)).toBeTruthy();
    await press('Keep account');

    expect(screen.queryByText('Delete my account')).toBeNull();
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('deletes, then cancels reminders, tidies up and signs out', async () => {
    await open();
    await AsyncStorage.setItem(activeGroupKey('rin'), 'fern');

    await press('Delete account');
    await press('Delete my account');

    await waitFor(() => expect(auth.signOut).toHaveBeenCalled());
    expect(deleteAccount).toHaveBeenCalled();
    expect(forgetReminders).toHaveBeenCalledWith('rin');
    expect(await AsyncStorage.getItem(activeGroupKey('rin'))).toBeNull();
  });

  it('stays signed in, with reminders, when it could not be deleted', async () => {
    jest.mocked(deleteAccount).mockRejectedValue(new Error('offline'));
    await open();

    await press('Delete account');
    await press('Delete my account');

    expect(await screen.findByText(/Couldn't delete your account/)).toBeTruthy();
    expect(forgetReminders).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  const failToDelete = async (code = '') => {
    jest.mocked(deleteAccount).mockRejectedValue({ code });
    await open();
    await AsyncStorage.setItem(activeGroupKey('rin'), 'fern');
    await press('Delete account');
    await press('Delete my account');
    await screen.findByText(/Couldn't delete your account/);
  };
  const unconfirmed = { userId: 'rin', confirmed: false };

  it('keeps this phone’s data while the outcome is unknown', async () => {
    await failToDelete();

    await forgetDeletedAccount();

    expect(forgetReminders).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(activeGroupKey('rin'))).toBe('fern');
    expect(await readDeletionMarker()).toEqual(unconfirmed);
  });

  it('forgets it once a lost reply turns out to be a deletion', async () => {
    jest.mocked(accountExists).mockResolvedValue(false);
    await failToDelete();
    await act(async () => {});
    expect((await readDeletionMarker())?.confirmed).toBe(true);

    await forgetDeletedAccount();

    expect(forgetReminders).toHaveBeenCalledWith('rin');
    expect(await AsyncStorage.getItem(activeGroupKey('rin'))).toBeNull();
    expect(await readDeletionMarker()).toBeNull();
  });

  it('keeps the note after a timeout, though the account is still there', async () => {
    jest.mocked(accountExists).mockResolvedValue(true);
    await failToDelete();

    await waitFor(() => expect(accountExists).toHaveBeenCalled());
    expect(await readDeletionMarker()).toEqual(unconfirmed);
  });

  it('drops the note when the server refused and the account is there', async () => {
    jest.mocked(accountExists).mockResolvedValue(true);
    await failToDelete('42501');

    await act(async () => {});
    expect(await readDeletionMarker()).toBeNull();
  });
});
