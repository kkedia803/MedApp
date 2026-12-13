import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import type { ColorValue } from 'react-native';

import { TabBar } from '@/components/tab-bar';
import { usePendingInvite } from '@/features/groups/pending-invite';
import { useTheme } from '@/theme/use-theme';

// Decorative: the tab's label names it.
function icon(name: AndroidSymbol) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return (
      <SymbolView
        name={{ android: name }}
        size={size}
        tintColor={color}
        importantForAccessibility="no-hide-descendants"
      />
    );
  };
}

export const unstable_settings = { anchor: 'today' };

export default function TabsLayout() {
  const { colors } = useTheme();
  const { code, clear } = usePendingInvite();

  // An invite link that arrived before sign-in or profile setup resumes here.
  useEffect(() => {
    if (!code) return;
    clear();
    router.push({ pathname: '/group/join', params: { code } });
  }, [code, clear]);

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="today" options={{ title: 'Today', tabBarIcon: icon('calendar_today') }} />
      <Tabs.Screen
        name="medicines"
        options={{ title: 'Medicines', tabBarIcon: icon('medication') }}
      />
      <Tabs.Screen name="group" options={{ title: 'Family', tabBarIcon: icon('group') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
