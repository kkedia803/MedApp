import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { AuthProvider } from '@/features/auth/auth-provider';
import { RootNavigator } from '@/features/auth/root-navigator';
import { GroupsProvider } from '@/features/groups/groups-provider';
import { PendingInviteProvider } from '@/features/groups/pending-invite';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';

  return (
    <AuthProvider>
      <GroupsProvider>
        <PendingInviteProvider>
          {/* Dark icons on the light background, light icons on the dark one. */}
          <StatusBar style={dark ? 'light' : 'dark'} />
          <RootNavigator />
        </PendingInviteProvider>
      </GroupsProvider>
    </AuthProvider>
  );
}
