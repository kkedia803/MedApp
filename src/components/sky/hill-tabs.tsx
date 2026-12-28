import { usePathname } from 'expo-router';
import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  type LayoutRectangle,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useInsets } from '@/components/use-insets';
import { LARGE_TEXT } from '@/components/use-large-text';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useNeedingCount } from '@/features/doses/needing';
import { useGroups } from '@/features/groups/groups-provider';
import { useStrings } from '@/i18n';
import { badge, onHill } from '@/theme/sky';
import { useTheme } from '@/theme/use-theme';

import { ease, TAB_MS } from './timing';

export type Place = 'me' | 'medicines' | 'family';

/** The order on the bar, and as routes. */
export const PLACES = [
  { place: 'me', route: 'today', href: '/today', flex: 1 },
  { place: 'medicines', route: 'medicines', href: '/medicines', flex: 1.4 },
  { place: 'family', route: 'group', href: '/group', flex: 1 },
] as const;

// The bar is as tall as its words make it, so screens use what it measured.
let measured = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
function measure(height: number) {
  if (measured === height) return;
  measured = height;
  for (const listener of listeners) listener();
}

/** Until measured: a guess, with room for "My medicines" on two lines of large text. */
const estimate = (fontScale: number) =>
  Math.max(64, Math.round(34 + (fontScale > LARGE_TEXT ? 2 : 1) * 20 * fontScale));

/** How high the bar stands from the bottom of the screen. */
export function useTabsRoom() {
  const { fontScale } = useWindowDimensions();
  const height = useSyncExternalStore(subscribe, () => measured);
  return useInsets().bottom + 6 + (height || estimate(fontScale));
}

const ICONS: Record<Place, AndroidSymbol> = { me: 'person', medicines: 'medication', family: 'group' };

/** The app's three places in one line, resting on the front hill. */
export function HillTabs({ selected, onSelect }: { selected: Place; onSelect: (place: Place) => void }) {
  const t = useStrings();
  const { typography } = useTheme();
  const insets = useInsets();
  const reduced = useReducedMotion();
  const { activeGroup } = useGroups();
  const needing = useNeedingCount(activeGroup?.id);
  // With a card or sheet over the tabs, the screen reader stays on it.
  const path = usePathname();
  const covered = !PLACES.some((each) => each.href === path);
  const labels: Record<Place, string> = { me: t.tabs.me, medicines: t.me.medicines, family: t.tabs.family };

  const [spots, setSpots] = useState<Partial<Record<Place, LayoutRectangle>>>({});
  const spot = spots[selected];
  const left = useSharedValue(0);
  const width = useSharedValue(0);
  useEffect(() => {
    if (!spot) return;
    const still = reduced || width.get() === 0;
    const to = (value: number) =>
      still ? value : withTiming(value, { duration: TAB_MS, easing: ease.out });
    left.set(to(spot.x));
    width.set(to(spot.width));
  }, [spot, reduced, left, width]);
  const highlight = useAnimatedStyle(() => ({ left: left.get(), width: width.get() }));

  return (
    <View
      accessibilityRole="tablist"
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      onLayout={(event) => measure(event.nativeEvent.layout.height)}
      style={[styles.bar, { bottom: insets.bottom + 6 }]}>
      {spot && <Animated.View style={[styles.selected, highlight]} />}
      {PLACES.map(({ place, flex }) => {
        const on = place === selected;
        const count = place === 'family' ? needing : 0;
        return (
          <Pressable
            key={place}
            accessibilityRole="tab"
            accessibilityLabel={labels[place]}
            accessibilityHint={count ? t.family.needing(count) : undefined}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(place)}
            onLayout={(event) => {
              const layout = event.nativeEvent.layout;
              setSpots((before) => ({ ...before, [place]: layout }));
            }}
            // The pill slides between places once they are measured.
            style={[styles.tab, { flex }, on && !spot && styles.still]}>
            <SymbolView
              name={{ android: ICONS[place] }}
              size={22}
              tintColor={onHill}
              importantForAccessibility="no-hide-descendants"
            />
            <Text style={[typography.overline, styles.label]}>{labels[place]}</Text>
            {count > 0 && (
              <View style={styles.badge} importantForAccessibility="no-hide-descendants">
                <Text allowFontScaling={false} style={[typography.overline, styles.label]}>
                  {count}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const pill = 'rgba(255,255,255,0.16)';

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 8, right: 8, minHeight: 64, flexDirection: 'row' },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 29,
    paddingVertical: 6,
    paddingHorizontal: 2,
    minHeight: 64,
  },
  selected: { position: 'absolute', top: 0, bottom: 0, borderRadius: 29, backgroundColor: pill },
  still: { backgroundColor: pill },
  label: { color: onHill, letterSpacing: 0, textAlign: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 12,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: badge,
  },
});
