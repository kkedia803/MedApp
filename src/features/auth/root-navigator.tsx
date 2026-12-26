import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useOpenTodayOnTap } from '@/features/reminders/use-open-today-on-tap';
import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { useAuth } from './auth-provider';

/** Signed out: sign-in. Signed in without a profile: profile setup. Otherwise: the tabs. */
export function RootNavigator() {
  const { status } = useAuth();
  const { colors } = useTheme();
  useOpenTodayOnTap(status === 'ready');

  if (status === 'loading') return <Opening />;
  if (status === 'error') return <CouldNotOpen />;

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={status === 'signed-out'}>
        <Stack.Screen name="(auth)/sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'needs-profile'}>
        <Stack.Screen name="profile" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'ready'}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="group/create" options={{ presentation: 'modal' }} />
        <Stack.Screen name="group/manage" options={{ presentation: 'modal' }} />
        <Stack.Screen name="group/invite" options={{ presentation: 'modal' }} />
        <Stack.Screen name="member/[memberId]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="dose/[doseId]/nudge" options={{ presentation: 'modal' }} />
        <Stack.Screen name="medicine/add" options={{ presentation: 'modal' }} />
        <Stack.Screen name="medicine/[medicineId]/edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="reminders/setup" options={{ presentation: 'modal' }} />
        <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      {/* Unguarded and last: it keeps the code of an invite link, then moves on. */}
      <Stack.Screen name="group/join" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

function Opening() {
  const t = useStrings();
  return (
    <Screen centered tone="hero">
      <StatusBar style="light" />
      <ActivityIndicator size="large" color={onHero} />
      <Message style={{ color: onHero, textAlign: 'center' }}>{t.opening.opening}</Message>
    </Screen>
  );
}

function CouldNotOpen() {
  const { retry, signOut } = useAuth();
  const t = useStrings();
  const [signOutFailed, setSignOutFailed] = useState(false);

  return (
    <Screen centered>
      <EmptyState
        art="warning"
        title={t.common.didNotLoad}
        accent={t.common.didNotLoadAccent}
        tone="error"
        message={t.opening.failed}>
        <Button label={t.common.tryAgain} onPress={retry} />
        <Button
          label={t.common.signOut}
          variant="secondary"
          onPress={() => signOut().catch(() => setSignOutFailed(true))}
        />
      </EmptyState>
      {signOutFailed && <Message tone="error">{t.common.signOutFailed}</Message>}
    </Screen>
  );
}
