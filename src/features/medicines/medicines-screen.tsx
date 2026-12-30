import { StyleSheet, View } from 'react-native';

import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useTabsRoom } from '@/components/sky/hill-tabs';
import { SkyView } from '@/components/sky/sky-view';
import { useInsets } from '@/components/use-insets';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import { useGroups } from '@/features/groups/groups-provider';
import { useViewer } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';

import { Medicines } from './medicines';

const CLOUDS = [{ x: 282, y: 130, width: 100 }];

/** The tab between Me and Family: your own medicines. */
export function MedicinesScreen() {
  const t = useStrings();
  const viewer = useViewer();
  const { groups, failed } = useGroups();
  const focused = useScreenFocused();
  const reduced = useReducedMotion();
  const insets = useInsets();
  const tabsRoom = useTabsRoom();
  // Gone for a moment while signing out.
  if (!viewer) return null;
  // As on Me: wait for the first answer about groups, not for a group.
  if (!groups && !failed) {
    return (
      <Screen centered>
        <Message>{t.medicines.loading}</Message>
      </Screen>
    );
  }

  return (
    <SkyView tab="medicines" hills={tabsRoom + 36} sun={{ x: 334, y: 108 }} clouds={CLOUDS} active={focused}>
      <View
        style={[styles.fill, { paddingTop: insets.top + 12, marginBottom: tabsRoom + 24 }]}
        importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
        <Medicines key={viewer.id} memberId={viewer.id} moving={focused && !reduced} />
      </View>
    </SkyView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
