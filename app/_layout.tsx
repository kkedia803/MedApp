import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { AuthProvider } from '@/features/auth/auth-provider';
import { RootNavigator } from '@/features/auth/root-navigator';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';

  return (
    <AuthProvider>
      {/* Dark icons on the light background, light icons on the dark one. */}
      <StatusBar style={dark ? 'light' : 'dark'} />
      <RootNavigator />
    </AuthProvider>
  );
}
