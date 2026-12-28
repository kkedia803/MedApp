import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';

import { HillTabs, PLACES } from '@/components/sky/hill-tabs';
import { usePendingInvite } from '@/features/groups/pending-invite';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

export const unstable_settings = { anchor: 'today' };

/** The app's three places: Me, My medicines and Family. */
export default function TabsLayout() {
  const t = useStrings();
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
      tabBar={({ state, navigateToTab }) => (
        <HillTabs
          selected={
            PLACES.find((each) => each.route === state.routes[state.index].name)?.place ?? 'me'
          }
          onSelect={(place) => {
            const name = PLACES.find((each) => each.place === place)!.route;
            const route = state.routes.find((each) => each.name === name);
            if (route) navigateToTab(route.key);
          }}
        />
      )}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="today" options={{ title: t.tabs.me }} />
      <Tabs.Screen name="medicines" options={{ title: t.me.medicines }} />
      <Tabs.Screen name="group" options={{ title: t.tabs.family }} />
    </Tabs>
  );
}
