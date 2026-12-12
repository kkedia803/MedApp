import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';

import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

// The only file that talks to the Google library.

export function isGoogleSignInConfigured(): boolean {
  return config.googleWebClientId !== '';
}

// The Web client ID makes Google return an ID token that Supabase accepts.
function configure() {
  GoogleSignin.configure({ webClientId: config.googleWebClientId });
}

/** Forgets the chosen Google account, so the next sign-in shows the chooser. */
async function forgetGoogleAccount() {
  if (!isGoogleSignInConfigured()) return;
  try {
    configure();
    await GoogleSignin.signOut();
  } catch {
    // Signing out of MedApp matters more; the chooser is a convenience.
  }
}

export async function signInWithGoogle(): Promise<'signed-in' | 'cancelled'> {
  if (!isGoogleSignInConfigured()) {
    throw new Error("Google sign-in isn't set up yet");
  }
  configure();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return 'cancelled';

  try {
    const { idToken } = response.data;
    if (!idToken) throw new Error('Google returned no ID token');
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
    if (error) throw error;
  } catch (error) {
    await forgetGoogleAccount();
    throw error;
  }
  return 'signed-in';
}

/** Signs out of this device only; works offline. */
export async function signOut(): Promise<void> {
  await forgetGoogleAccount();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}
