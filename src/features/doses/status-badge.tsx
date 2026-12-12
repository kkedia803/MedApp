import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/use-theme';

import type { Dose } from './doses-api';

const BADGES = {
  pending: { label: 'Pending', icon: 'schedule', fill: 'pending', on: 'onPending' },
  taken: { label: 'Taken', icon: 'check_circle', fill: 'taken', on: 'onTaken' },
  missed: { label: 'Missed', icon: 'error', fill: 'missed', on: 'onMissed' },
  skipped: { label: 'Skipped', icon: 'do_not_disturb_on', fill: 'skipped', on: 'onSkipped' },
} as const satisfies Record<Dose['status'], { icon: AndroidSymbol } & Record<string, string>>;

export const statusLabel = (status: Dose['status']) => BADGES[status].label;

/** A status as an icon, a word and a colour. Read out once, as the word. */
export function StatusBadge({ status }: { status: Dose['status'] }) {
  const { colors, typography, spacing, radii } = useTheme();
  const { label, icon, fill, on } = BADGES[status];

  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.badge,
        {
          gap: spacing.xs,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          borderRadius: radii.pill,
          backgroundColor: colors[fill],
        },
      ]}>
      <SymbolView
        name={{ android: icon }}
        size={typography.label.fontSize}
        tintColor={colors[on]}
        importantForAccessibility="no-hide-descendants"
      />
      <Text style={[typography.label, { color: colors[on] }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
});
