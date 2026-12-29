import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useOpenTodayOnTap } from '@/features/reminders/use-open-today-on-tap';
import { useTheme } from '@/theme/use-theme';

import { useAuth } from './auth-provider';

const overlay = {
  presentation: 'transparentModal',
  animation: 'none',
  contentStyle: { backgroundColor: 'transparent' },
} as const;

/** Signed out: sign-in. Signed in without a profile: profile setup. Otherwise: the tabs. */
export function RootNavigator() {
  const { status } = useAuth();
  const { colors } = useTheme();
  useOpenTodayOnTap(status === 'ready');

  if (status === 'loading') return <Opening />;
  if (status === 'error') return <CouldNotOpen />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // A short rise and fade: quicker than Android's own slide.
        animation: 'fade_from_bottom',
        contentStyle: { backgroundColor: colors.background },
      }}>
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
        <Stack.Screen name="group/invite" options={{ presentation: 'modal' }} />
        <Stack.Screen name="group/welcome" options={{ presentation: 'modal' }} />
        <Stack.Screen name="groups/index" />
        <Stack.Screen name="groups/[groupId]" />
        <Stack.Screen name="people/index" />
        <Stack.Screen name="people/[userId]" />
        {/* These two slide up over the screen beneath, which stays in view. */}
        <Stack.Screen name="member/[memberId]" options={overlay} />
        <Stack.Screen name="day/[memberId]" options={overlay} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="history/[memberId]" />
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
    <Screen centered phase="dawn">
      <Spinner />
      <Message style={{ textAlign: 'center' }}>{t.opening.opening}</Message>
    </Screen>
  );
}

/** Inside the sky, so that it takes its ink. */
function Spinner() {
  return <ActivityIndicator size="large" color={useTheme().colors.primary} />;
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
