import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { AuthProvider } from '@/features/auth/auth-provider';
import { RootNavigator } from '@/features/auth/root-navigator';
import { GroupsProvider } from '@/features/groups/groups-provider';
import { PendingInviteProvider } from '@/features/groups/pending-invite';
import { ReminderProvider } from '@/features/reminders/reminder-provider';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';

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
