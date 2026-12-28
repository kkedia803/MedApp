import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { useTabsRoom } from '@/components/sky/hill-tabs';
import { SkyView } from '@/components/sky/sky-view';
import { useInsets } from '@/components/use-insets';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import { useAuth } from '@/features/auth/auth-provider';
import { GroupTab } from '@/features/groups/group-tab';
import { useGroups } from '@/features/groups/groups-provider';
import { useStrings } from '@/i18n';

import { Medicines } from './medicines';

const CLOUDS = [{ x: 282, y: 130, width: 100 }];

/** The tab between Me and Family: your own medicines. */
export function MedicinesScreen() {
  const t = useStrings();
  const { profile } = useAuth();
  const { activeGroup, reload } = useGroups();
  const focused = useScreenFocused();
  const reduced = useReducedMotion();
  const insets = useInsets();
  const tabsRoom = useTabsRoom();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  // Gone for a moment while signing out.
  if (!profile) return null;

  if (!activeGroup) {
    return (
      <GroupTab
        title={t.me.yourMedicines}
        accent={t.me.medicinesAccent}
        empty={t.medicines.empty}
        noGroup={<Button label={t.family.goToFamily} onPress={() => router.navigate('/group')} />}>
        {() => null}
      </GroupTab>
    );
  }

  return (
    <SkyView tab="medicines" hills={tabsRoom + 36} sun={{ x: 334, y: 108 }} clouds={CLOUDS} active={focused}>
      <View
        style={[styles.fill, { paddingTop: insets.top + 12, marginBottom: tabsRoom + 24 }]}
        importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
        <Medicines
          key={activeGroup.id}
          group={activeGroup}
          memberId={profile.id}
          viewerId={profile.id}
          moving={focused && !reduced}
        />
      </View>
    </SkyView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
