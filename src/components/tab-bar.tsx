import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

// The widest label ("Medicines") needs about this much at the default font size.
const MIN_TAB_WIDTH = 82;

/**
 * A floating pill in place of the default tab bar, which has a fixed height and
 * tiny labels. Its labels grow with the font size, in two rows when four do not fit.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, gradients, typography, spacing, minTouchTarget } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const twoRows = width / state.routes.length < MIN_TAB_WIDTH * fontScale;

  return (
    <View
      style={{
        backgroundColor: colors.background,
        paddingHorizontal: spacing.md,
        paddingTop: spacing.xs,
        paddingBottom: insets.bottom + spacing.sm,
      }}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.bar,
          {
            padding: 6,
            backgroundColor: colors.surface,
            borderColor: colors.hairline,
            shadowColor: colors.shadow,
          },
        ]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = index === state.index;
          const color = focused ? onHero : colors.mutedText;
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
                  minHeight: minTouchTarget + spacing.sm,
                  paddingVertical: spacing.xs,
                },
              ]}>
              {focused && (
                <LinearGradient
                  colors={gradients.action}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[StyleSheet.absoluteFill, styles.pill]}
                />
              )}
              {options.tabBarIcon?.({ focused, color, size: 24 })}
              <Text style={[typography.overline, styles.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 36, borderWidth: 1, elevation: 6 },
  tab: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 30 },
  label: { textAlign: 'center', letterSpacing: 0 },
});
