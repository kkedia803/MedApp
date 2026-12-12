import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/use-theme';

// The widest label ("Medicines") needs about this much at the default font size.
const MIN_TAB_WIDTH = 88;

/**
 * Replaces the default tab bar, which has a fixed height and tiny labels. This one
 * uses the body text size, grows with it, and makes two rows when four do not fit.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, typography, spacing, minTouchTarget } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const twoRows = width / state.routes.length < MIN_TAB_WIDTH * fontScale;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: insets.bottom,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = index === state.index;
        const color = focused ? colors.primary : colors.mutedText;
        const label = options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={[
              styles.tab,
              {
                flexBasis: twoRows ? '50%' : 0,
                minHeight: minTouchTarget,
                paddingVertical: spacing.sm,
                borderTopColor: focused ? colors.primary : 'transparent',
              },
            ]}>
            {options.tabBarIcon?.({ focused, color, size: 28 })}
            <Text style={[typography.label, styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', borderTopWidth: 4 },
  label: { textAlign: 'center' },
});
