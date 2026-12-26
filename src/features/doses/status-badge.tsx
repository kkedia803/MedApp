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
  const pending = status === 'pending';

  return (
    <View accessible accessibilityLabel={label} style={styles.badge}>
      <View
        style={[
          styles.mark,
          pending
            ? { borderWidth: 2, borderColor: colors.border }
            : { backgroundColor: colors[on] },
        ]}>
        {!pending && (
          <SymbolView
            name={{ android: icon }}
            size={20}
            tintColor={colors[fill]}
            importantForAccessibility="no-hide-descendants"
          />
        )}
      </View>
      <Text style={[typography.overline, styles.word, { color: pending ? colors.mutedText : colors[on] }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', minWidth: 62 },
  mark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  word: { letterSpacing: 0 },
});
