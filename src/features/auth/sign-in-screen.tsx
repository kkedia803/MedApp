import { useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';

import { isGoogleSignInConfigured, signInWithGoogle } from './google-sign-in';

export function SignInScreen() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const configured = isGoogleSignInConfigured();

  async function onPress() {
    setBusy(true);
    setFailed(false);
    try {
      // On success the route guard replaces this screen, so stay busy.
      if ((await signInWithGoogle()) === 'cancelled') setBusy(false);
    } catch (error) {
      // The code tells setup mistakes apart ("10" means the SHA-1 or package name is wrong).
      if (__DEV__) {
        const { code, message } = error as { code?: string; message?: string };
        console.warn(`Google sign-in failed: ${code ?? ''} ${message ?? ''}`);
      }
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Screen centered>
      <Title>MedApp</Title>
      <Message>{"Keep track of your family's medicines."}</Message>
      {!configured && <Message tone="error">{"Google sign-in isn't set up yet"}</Message>}
      {!configured && __DEV__ && (
        <Message tone="muted">
          Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env (see docs/SETUP.md), then restart Metro.
        </Message>
      )}
      {failed && <Message tone="error">{"Couldn't sign in. Try again."}</Message>}
      <Button
        label={busy ? 'Signing in…' : 'Continue with Google'}
        busy={busy}
        disabled={!configured}
        onPress={onPress}
      />
    </Screen>
  );
}
