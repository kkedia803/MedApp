import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AuthProvider } from '@/features/auth/auth-provider';
import { RootNavigator } from '@/features/auth/root-navigator';
import { GroupsProvider } from '@/features/groups/groups-provider';
import { PendingInviteProvider } from '@/features/groups/pending-invite';
import { ReminderProvider } from '@/features/reminders/reminder-provider';
import { loadLanguage } from '@/i18n/choice';

// A link to a modal route, such as an invite, opens it over the tabs.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';

  useEffect(() => {
    loadLanguage();
  }, []);

  return (
    <AuthProvider>
      <GroupsProvider>
        <PendingInviteProvider>
          <ReminderProvider>
            {/* Dark icons on the light background, light icons on the dark one. */}
            <StatusBar style={dark ? 'light' : 'dark'} />
            <RootNavigator />
          </ReminderProvider>
        </PendingInviteProvider>
      </GroupsProvider>
    </AuthProvider>
  );
}
