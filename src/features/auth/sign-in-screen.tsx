import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Float, Rise } from '@/components/motion';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';
import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { isGoogleSignInConfigured, signInWithGoogle } from './google-sign-in';

export function SignInScreen() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const configured = isGoogleSignInConfigured();
  const { typography, spacing } = useTheme();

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
    <Screen
      tone="hero"
      footer={
        <>
          {!configured && (
            <Message tone="error" style={white}>
              {"Google sign-in isn't set up yet"}
            </Message>
          )}
          {!configured && __DEV__ && (
            <Message style={white}>
              Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env (see docs/SETUP.md), then restart Metro.
            </Message>
          )}
          {failed && (
            <Message tone="error" style={white}>
              {"Couldn't sign in. Try again."}
            </Message>
          )}
          <Button
            label={busy ? 'Signing in…' : 'Continue with Google'}
            variant="onHero"
            busy={busy}
            disabled={!configured}
            onPress={onPress}
          />
          <Message style={[typography.caption, white]}>Your family group is invite-only</Message>
        </>
      }>
      <StatusBar style="light" />
      <View style={styles.hero}>
        <Float>
          <Image source={require('../../../assets/art/hero.png')} style={styles.art} />
        </Float>
      </View>
      <Rise style={{ gap: spacing.md }}>
        <Title accent="together." color={onHero} style={styles.title}>
          Never miss a dose, together.
        </Title>
        <Message style={white}>{"Keep track of your family's medicines."}</Message>
      </Rise>
    </Screen>
  );
}

const white = { color: onHero, textAlign: 'center' } as const;

const styles = StyleSheet.create({
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  art: { width: 300, height: 300 },
  title: { textAlign: 'center', fontSize: 44, lineHeight: 52 },
});
