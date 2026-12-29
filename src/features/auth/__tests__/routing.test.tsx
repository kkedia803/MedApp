import { router as appRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import {
  confirmDeletion,
  markDeletion,
  readDeletionMarker,
} from '@/features/auth/deletion-marker';
import { fetchDoseOwner } from '@/features/doses/doses-api';
import { fetchGroups, fetchMemberships, joinGroup, previewInvite } from '@/features/groups/groups-api';
import { fetchProfile, saveProfile } from '@/features/profile/profile-api';
import { removePushToken } from '@/features/push/push-token';
import { forgetReminders } from '@/features/reminders/engine';

// Renders the real routes in app/, with Supabase and Google replaced.

type Session = { user: { id: string } } | null;

const mockAuth = {
  session: null as Session,
  sessionError: null as Error | null,
  listeners: new Set<(event: string, session: Session) => void>(),
  emit(event: string, session: Session) {
    mockAuth.session = session;
    mockAuth.listeners.forEach((listener) => listener(event, session));
  },
};

jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@/features/doses/live-doses', () => ({ watchDoses: () => () => {} }));
jest.mock('@/features/reminders/engine', () => ({
  clearReminders: jest.fn(async () => {}),
  forgetReminders: jest.fn(async () => {}),
  handleResponse: jest.fn(async () => {}),
  syncReminders: jest.fn(async () => null),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: mockAuth.session },
        error: mockAuth.sessionError,
      })),
      onAuthStateChange: jest.fn((listener) => {
        mockAuth.listeners.add(listener);
        return { data: { subscription: { unsubscribe: () => mockAuth.listeners.delete(listener) } } };
      }),
      signInWithIdToken: jest.fn(async () => {
        mockAuth.emit('SIGNED_IN', { user: { id: 'user-a' } });
        return { error: null };
      }),
      signOut: jest.fn(async () => {
        mockAuth.emit('SIGNED_OUT', null);
        return { error: null };
      }),
      startAutoRefresh: jest.fn(),
      stopAutoRefresh: jest.fn(),
    },
  },
}));
jest.mock('@/lib/config', () => ({ config: { googleWebClientId: 'test-web-client-id' } }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'success', data: { idToken: 'test-id-token' } })),
    signOut: jest.fn(async () => null),
  },
  isSuccessResponse: (response: { type: string }) => response.type === 'success',
}));
jest.mock('@/features/profile/profile-api', () => ({
  fetchProfile: jest.fn(),
  saveProfile: jest.fn(),
}));
jest.mock('@/features/groups/groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMemberships: jest.fn(),
  previewInvite: jest.fn(),
  joinGroup: jest.fn(),
}));
jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));
jest.mock('@/features/doses/doses-api', () => ({
  fetchDoses: jest.fn(async () => []),
  fetchDoseOwner: jest.fn(),
}));
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(async () => ({ editors: [], editable: [] })),
}));
jest.mock('expo-localization', () => ({ getCalendars: () => [{ timeZone: 'Asia/Kolkata' }] }));

const profile = { id: 'user-a', display_name: 'Rin', phone: null, timezone: 'Asia/Kolkata' };
const signedIn = { user: { id: 'user-a' } };
const fern = { id: 'group-fern', name: 'Fern family' };
/** Only the Today tab has it. */
const onToday = 'No doses scheduled today.';

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.session = null;
  mockAuth.sessionError = null;
  mockAuth.listeners.clear();
  jest.mocked(fetchProfile).mockReset().mockResolvedValue(null);
  jest.mocked(saveProfile).mockReset().mockResolvedValue(profile);
  jest.mocked(fetchGroups).mockReset().mockResolvedValue([fern]);
  jest.mocked(fetchMemberships).mockReset().mockResolvedValue([]);
  jest.mocked(fetchDoseOwner).mockReset().mockResolvedValue(null);
  jest.mocked(previewInvite).mockReset().mockResolvedValue({ status: 'valid', groupName: 'Fern family' });
  jest.mocked(joinGroup).mockReset().mockResolvedValue({ status: 'joined', groupId: fern.id });
});

async function signInAndSaveProfile() {
  await fireEvent.press(await screen.findByText('Continue with Google'));
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Rin');
  await fireEvent.press(screen.getByText('Save profile'));
}

async function open(initialUrl: string) {
  const router = await renderRouter('./app', { initialUrl });
  return router;
}

describe('route guard', () => {
  it.each([
    '/',
    '/profile',
    '/today',
    '/settings',
    '/group/create',
    '/group/invite',
    '/member/user-a',
    '/medicine/add',
    '/medicine/abc/edit',
  ])('sends a signed-out visitor of %s to sign-in', async (url) => {
    const router = await open(url);

    expect(await screen.findByText('Continue with Google')).toBeTruthy();
    expect(router.getPathname()).toBe('/sign-in');
    expect(fetchProfile).not.toHaveBeenCalled();
  });

  it.each(['/', '/sign-in'])('sends a new user at %s to profile setup', async (url) => {
    mockAuth.session = signedIn;
    const router = await open(url);

    expect(await screen.findByText('Your profile')).toBeTruthy();
    expect(router.getPathname()).toBe('/profile');
  });

  it.each(['/', '/sign-in', '/profile'])('sends a returning user at %s to Today', async (url) => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    const router = await open(url);

    expect(await screen.findByText(onToday)).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
  });

  it('sends a returning user without a group to the Group tab', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    jest.mocked(fetchGroups).mockResolvedValue([]);
    const router = await open('/');

    expect(await screen.findByText("You haven't joined a group yet.")).toBeTruthy();
    expect(router.getPathname()).toBe('/group');
  });

  it('goes from sign-in through profile setup to the tabs, and back on sign out', async () => {
    const router = await open('/');

    await signInAndSaveProfile();

    expect(await screen.findByText(onToday)).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
    expect(saveProfile).toHaveBeenCalledWith('user-a', {
      display_name: 'Rin',
      phone: null,
      timezone: 'Asia/Kolkata',
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.press(await screen.findByText('Sign out'));

    expect(await screen.findByText('Continue with Google')).toBeTruthy();
    expect(router.getPathname()).toBe('/sign-in');
    expect(removePushToken).toHaveBeenCalled();
  });

  const tap = (data: object) =>
    jest.mocked(Notifications.getLastNotificationResponse).mockReturnValueOnce({
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: { request: { content: { data } } },
    } as never);
  const oak = { id: 'group-oak', name: 'Oak family' };

  it("opens the other person's day from a tapped missed-dose alert, found from the dose", async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    jest.mocked(fetchDoseOwner).mockResolvedValue('user-b');
    jest.mocked(fetchMemberships).mockResolvedValue(
      ['user-a', 'user-b'].map((userId) => ({
        groupId: 'group-oak',
        userId,
        name: userId === 'user-a' ? 'Rin' : 'Ari',
        isAdmin: false,
        timezone: 'Asia/Kolkata',
        joinedAt: 0,
        shares: true,
      })),
    );
    tap({ kind: 'missed', doseId: 'd', groupId: 'group-oak' });
    const router = await open('/settings');

    await waitFor(() => expect(router.getPathname()).toBe('/member/user-b'));
    // Their day is loaded, not left waiting.
    expect(await screen.findByRole('header', { name: "Ari's day" })).toBeTruthy();
    expect(await screen.findByText('A quiet day')).toBeTruthy();
    expect(fetchDoseOwner).toHaveBeenCalledWith('d');
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });

  it('stops at Family when the dose can no longer be seen', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    tap({ kind: 'missed', doseId: 'd', groupId: 'group-oak' });
    const router = await open('/settings');

    await waitFor(() => expect(router.getPathname()).toBe('/group'));
  });

  it('opens Today from a tapped nudge, which is about your own dose', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    tap({ kind: 'nudge', doseId: 'd', groupId: 'group-fern' });
    const router = await open('/settings');

    await waitFor(() => expect(router.getPathname()).toBe('/today'));
    expect(await screen.findByText(onToday)).toBeTruthy();
    expect(fetchDoseOwner).not.toHaveBeenCalled();
  });

  it('shows the opening message while the profile loads', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockReturnValue(new Promise(() => {}));
    await open('/');

    expect(screen.getByText('Opening MedApp…')).toBeTruthy();
    expect(screen.queryByText('Continue with Google')).toBeNull();
  });

  it('offers a retry when the profile cannot be read', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(profile);
    await open('/');

    expect(await screen.findByText("Couldn't open MedApp")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText(onToday)).toBeTruthy();
  });

  it('offers a retry when the session cannot be read', async () => {
    mockAuth.sessionError = new Error('offline');
    await open('/');

    expect(await screen.findByText("Couldn't open MedApp")).toBeTruthy();
    mockAuth.sessionError = null;
    await fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText('Continue with Google')).toBeTruthy();
  });

  it('returns to sign-in when the session ends elsewhere', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    await open('/');
    await screen.findByText(onToday);

    await act(async () => mockAuth.emit('SIGNED_OUT', null));

    await waitFor(() => expect(screen.getByText('Continue with Google')).toBeTruthy());
  });
});

describe('invite link', () => {
  const link = '/group/join?code=abc123';

  it('keeps the code through sign-in and profile setup, then asks before joining', async () => {
    jest.mocked(fetchGroups).mockResolvedValueOnce([]).mockResolvedValue([fern]);
    const router = await open(link);

    expect(await screen.findByText('Continue with Google')).toBeTruthy();
    expect(router.getPathname()).toBe('/sign-in');
    expect(previewInvite).not.toHaveBeenCalled();
    await signInAndSaveProfile();

    expect(await screen.findByText('Join Fern family')).toBeTruthy();
    expect(router.getPathname()).toBe('/group/join');
    expect(screen.getByLabelText('Invite code').props.value).toBe('abc123');
    expect(previewInvite).toHaveBeenCalledWith('abc123');
    expect(joinGroup).not.toHaveBeenCalled();

    jest.mocked(fetchMemberships).mockResolvedValue(
      [{ groupId: fern.id, userId: 'user-a', name: 'Rin', isAdmin: false, timezone: 'Asia/Kolkata', joinedAt: 0, shares: null }],
    );
    await fireEvent.press(screen.getByText('Join Fern family'));

    // Asked what the group sees, with the answer loaded, right after signing in.
    expect(await screen.findByText('Who may edit your medicines?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Not now'));
    expect(await screen.findByText(onToday)).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
    expect(joinGroup).toHaveBeenCalledWith('abc123');
  });

  it('keeps the code while a signed-in user sets up their profile', async () => {
    mockAuth.session = signedIn;
    const router = await open(link);

    expect(await screen.findByText('Your profile')).toBeTruthy();
    expect(router.getPathname()).toBe('/profile');
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Rin');
    await fireEvent.press(screen.getByText('Save profile'));

    expect(await screen.findByText('Join Fern family')).toBeTruthy();
    expect(router.getPathname()).toBe('/group/join');
  });

  it('keeps what was typed when a link arrives during profile setup', async () => {
    mockAuth.session = signedIn;
    const router = await open('/');
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Rin');

    await act(async () => appRouter.push(link));

    expect(router.getPathname()).toBe('/profile');
    expect(screen.getByLabelText('Name').props.value).toBe('Rin');
    await fireEvent.press(screen.getByText('Save profile'));
    expect(await screen.findByText('Join Fern family')).toBeTruthy();
  });

  it('opens straight away for a user who is ready, and Close leaves them in the app', async () => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    const router = await open(link);

    expect(await screen.findByText('Join Fern family')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close'));

    // The link opened over the tabs, so closing it returns to them.
    expect(await screen.findByText(onToday)).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
  });

  it('is not offered again after it has been closed', async () => {
    const router = await open(link);
    await signInAndSaveProfile();
    await fireEvent.press(await screen.findByLabelText('Close'));

    expect(await screen.findByText(onToday)).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
  });
});

describe('after an account deletion whose reply was lost', () => {
  it('forgets the data of a confirmed deletion when the phone is signed out', async () => {
    await confirmDeletion('user-a');

    await open('/');

    await waitFor(() => expect(forgetReminders).toHaveBeenCalledWith('user-a'));
    await act(async () => {});
    expect(await readDeletionMarker()).toBeNull();
  });

  it('keeps the data when signed out without knowing the outcome', async () => {
    await markDeletion('user-a');

    await open('/');

    await screen.findByText('Continue with Google');
    expect(forgetReminders).not.toHaveBeenCalled();
  });

  it('drops the note when the account is still there', async () => {
    await markDeletion('user-a');
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);

    await open('/');

    await act(async () => {});
    expect(await readDeletionMarker()).toBeNull();
    expect(forgetReminders).not.toHaveBeenCalled();
  });

  it.each([
    ['gone', async () => null, 1],
    ['unknown', async () => Promise.reject(new Error('offline')), 0],
  ])('asks before signing out, account %s', async (_case, answer, forgotten) => {
    await markDeletion('user-a');
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockRejectedValueOnce(new Error('offline')).mockImplementation(answer);

    await open('/');
    await fireEvent.press(await screen.findByText('Sign out'));

    await screen.findByText('Continue with Google');
    await waitFor(() => expect(forgetReminders).toHaveBeenCalledTimes(forgotten));
  });
});
