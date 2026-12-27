import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Float, Rise } from '@/components/motion';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';
import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { isGoogleSignInConfigured, signInWithGoogle } from './google-sign-in';

export function SignInScreen() {
  const t = useStrings();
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
              {t.signIn.notSetUp}
            </Message>
          )}
          {!configured && __DEV__ && (
            <Message style={white}>
              {t.signIn.setUpHint}
            </Message>
          )}
          {failed && (
            <Message tone="error" style={white}>
              {t.signIn.failed}
            </Message>
          )}
          <Button
            label={busy ? t.signIn.busy : t.signIn.google}
            variant="onHero"
            busy={busy}
            disabled={!configured}
            onPress={onPress}
          />
          <Message style={[typography.caption, white]}>{t.signIn.inviteOnly}</Message>
        </>
      }>
      <StatusBar style="light" />
      <View style={styles.hero}>
        <Float>
          <Image source={require('../../../assets/art/hero.png')} style={styles.art} />
        </Float>
      </View>
      <Rise style={{ gap: spacing.md }}>
        <Title accent={t.signIn.headlineAccent} color={onHero} style={styles.title}>
          {t.signIn.headline}
        </Title>
        <Message style={white}>{t.signIn.subline}</Message>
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
