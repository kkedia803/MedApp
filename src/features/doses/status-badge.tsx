import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { strings, useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import type { Dose } from './doses-api';

const BADGES = {
  pending: { icon: 'schedule', fill: 'pending', on: 'onPending' },
  taken: { icon: 'check', fill: 'taken', on: 'onTaken' },
  missed: { icon: 'priority_high', fill: 'missed', on: 'onMissed' },
  skipped: { icon: 'remove', fill: 'skipped', on: 'onSkipped' },
} as const satisfies Record<Dose['status'], { icon: AndroidSymbol } & Record<string, string>>;

export const statusLabel = (status: Dose['status']) => strings().status[status];

/** A status as a round mark, a word and a colour. Read out once, as the word. */
export function StatusBadge({ status }: { status: Dose['status'] }) {
  const t = useStrings();
  const { colors, typography } = useTheme();
  const { icon, fill, on } = BADGES[status];
  const label = t.status[status];
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.badge, { backgroundColor: colors[fill] }]}>
      <SymbolView
        name={{ android: icon }}
        size={16}
        tintColor={colors[on]}
        importantForAccessibility="no-hide-descendants"
      />
      <Text style={[typography.overline, styles.word, { color: colors[on] }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  word: { letterSpacing: 0 },
});
