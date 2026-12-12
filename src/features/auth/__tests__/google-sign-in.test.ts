import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

import { isGoogleSignInConfigured, signInWithGoogle, signOut } from '../google-sign-in';

jest.mock('@/lib/config', () => ({ config: { googleWebClientId: '' } }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { signInWithIdToken: jest.fn(), signOut: jest.fn() } },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
  },
  isSuccessResponse: (response: { type: string }) => response.type === 'success',
}));

const google = jest.mocked(GoogleSignin);
const auth = jest.mocked(supabase.auth);
const success = { type: 'success', data: { idToken: 'test-id-token' } } as never;

beforeEach(() => {
  jest.resetAllMocks();
  config.googleWebClientId = 'test-web-client-id';
  auth.signInWithIdToken.mockResolvedValue({ error: null } as never);
  auth.signOut.mockResolvedValue({ error: null });
  google.signIn.mockResolvedValue(success);
});

describe('signInWithGoogle', () => {
  it('does nothing with Google until the Web client ID is set', async () => {
    config.googleWebClientId = '';

    expect(isGoogleSignInConfigured()).toBe(false);
    await expect(signInWithGoogle()).rejects.toThrow("Google sign-in isn't set up yet");
    expect(google.signIn).not.toHaveBeenCalled();
  });

  it('gives the Google ID token to Supabase', async () => {
    await expect(signInWithGoogle()).resolves.toBe('signed-in');

    expect(google.configure).toHaveBeenCalledWith({ webClientId: 'test-web-client-id' });
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'google',
      token: 'test-id-token',
    });
  });

  it('reports a closed account chooser as cancelled', async () => {
    google.signIn.mockResolvedValue({ type: 'cancelled', data: null });

    await expect(signInWithGoogle()).resolves.toBe('cancelled');
    expect(auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it.each([
    ['Google returns no token', () => google.signIn.mockResolvedValue({
      type: 'success',
      data: { idToken: null },
    } as never)],
    ['Supabase rejects the token', () => auth.signInWithIdToken.mockResolvedValue({
      error: new Error('bad audience'),
    } as never)],
  ])('forgets the Google account when %s', async (_name, arrange) => {
    arrange();

    await expect(signInWithGoogle()).rejects.toThrow();
    expect(google.signOut).toHaveBeenCalled();
  });
});

describe('signOut', () => {
  it('signs out of Google and of this device only', async () => {
    await signOut();

    expect(google.signOut).toHaveBeenCalled();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('still signs out of Supabase when Google fails', async () => {
    google.signOut.mockRejectedValue(new Error('no play services'));

    await signOut();

    expect(auth.signOut).toHaveBeenCalled();
  });
});
