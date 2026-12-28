import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useInsets } from '@/components/use-insets';
import { useNeedingCount } from '@/features/doses/needing';
import { useGroups } from '@/features/groups/groups-provider';
import { useStrings } from '@/i18n';
import { badge, onHill } from '@/theme/sky';
import { useTheme } from '@/theme/use-theme';

export type Place = 'me' | 'family';

/** How high the two tabs stand at the phone's text size. */
const tabHeight = (fontScale: number) => Math.max(58, Math.round(32 + 20 * fontScale + 8));

/** The room a screen leaves at its foot for the tabs. */
export function useTabsRoom() {
  const { fontScale } = useWindowDimensions();
  return useInsets().bottom + 6 + tabHeight(fontScale);
}

/** The two places in the app, resting on the front hill. */
export function HillTabs({ selected, onSelect }: { selected: Place; onSelect: (place: Place) => void }) {
  const t = useStrings();
  const { typography } = useTheme();
  const { fontScale } = useWindowDimensions();
  const insets = useInsets();
  const { activeGroup } = useGroups();
  const needing = useNeedingCount(activeGroup?.id);

  const tab = (place: Place, icon: AndroidSymbol, label: string) => {
    const on = place === selected;
    const count = place === 'family' ? needing : 0;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityHint={count ? t.family.needing(count) : undefined}
        accessibilityState={{ selected: on }}
        onPress={() => onSelect(place)}
        style={[styles.tab, on && styles.selected]}>
        <SymbolView
          name={{ android: icon }}
          size={22}
          tintColor={onHill}
          importantForAccessibility="no-hide-descendants"
        />
        <Text style={[typography.overline, styles.label]}>{label}</Text>
        {count > 0 && (
          <View style={styles.badge} importantForAccessibility="no-hide-descendants">
            <Text allowFontScaling={false} style={[typography.overline, styles.label]}>
              {count}
            </Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          bottom: insets.bottom + 6,
          minHeight: tabHeight(fontScale),
          left: fontScale > 1.3 ? 24 : 60,
          right: fontScale > 1.3 ? 24 : 60,
        },
      ]}>
      {tab('me', 'person', t.tabs.me)}
      {tab('family', 'group', t.tabs.family)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', flexDirection: 'row', padding: 3 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 29, paddingVertical: 4 },
  selected: { backgroundColor: 'rgba(255,255,255,0.16)' },
  label: { color: onHill, letterSpacing: 0, textAlign: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 20,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: badge,
  },
});
