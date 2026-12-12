import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { fetchProfile, saveProfile } from '@/features/profile/profile-api';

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
jest.mock('expo-localization', () => ({ getCalendars: () => [{ timeZone: 'Asia/Kolkata' }] }));

const profile = { id: 'user-a', display_name: 'Rin', phone: null, timezone: 'Asia/Kolkata' };
const signedIn = { user: { id: 'user-a' } };

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.session = null;
  mockAuth.sessionError = null;
  mockAuth.listeners.clear();
  jest.mocked(fetchProfile).mockReset().mockResolvedValue(null);
  jest.mocked(saveProfile).mockReset().mockResolvedValue(profile);
});

async function open(initialUrl: string) {
  const router = await renderRouter('./app', { initialUrl });
  return router;
}

describe('route guard', () => {
  it.each(['/', '/profile'])('sends a signed-out visitor of %s to sign-in', async (url) => {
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

  it.each(['/', '/sign-in', '/profile'])('sends a returning user at %s home', async (url) => {
    mockAuth.session = signedIn;
    jest.mocked(fetchProfile).mockResolvedValue(profile);
    const router = await open(url);

    expect(await screen.findByText('Signed in as Rin')).toBeTruthy();
    expect(router.getPathname()).toBe('/');
  });

  it('goes from sign-in through profile setup to home, and back on sign out', async () => {
    const router = await open('/');

    await fireEvent.press(await screen.findByText('Continue with Google'));
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Rin');
    await fireEvent.press(screen.getByText('Save profile'));

    expect(await screen.findByText('Signed in as Rin')).toBeTruthy();
    expect(router.getPathname()).toBe('/');
    expect(saveProfile).toHaveBeenCalledWith('user-a', {
      display_name: 'Rin',
      phone: null,
      timezone: 'Asia/Kolkata',
    });

    await fireEvent.press(screen.getByText('Sign out'));

    expect(await screen.findByText('Continue with Google')).toBeTruthy();
    expect(router.getPathname()).toBe('/sign-in');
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

    expect(await screen.findByText('Signed in as Rin')).toBeTruthy();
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
    await screen.findByText('Signed in as Rin');

    await act(async () => mockAuth.emit('SIGNED_OUT', null));

    await waitFor(() => expect(screen.getByText('Continue with Google')).toBeTruthy());
  });
});
