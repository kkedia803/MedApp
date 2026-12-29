import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ListGroup } from '@/components/list-group';
import { Overline } from '@/components/section-heading';
import { useTheme } from '@/theme/use-theme';

type Props = {
  title: string;
  icon: AndroidSymbol;
  count: number;
  /** Draws a coloured edge, for the people who may change things. */
  strong?: boolean;
  children: ReactNode;
};

/** A headed list with how many are in it, clearly apart from the next one. */
export function Section({ title, icon, count, strong, children }: Props) {
  const { colors, typography, spacing, radii } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={[styles.head, { gap: spacing.sm }]}>
        <SymbolView
          name={{ android: icon }}
          size={18}
          tintColor={colors.mutedText}
          importantForAccessibility="no-hide-descendants"
        />
        <View style={styles.fill}>
          <Overline>{title}</Overline>
        </View>
        <Text style={[typography.overline, styles.count, { color: colors.onSoft, backgroundColor: colors.soft }]}>
          {count}
        </Text>
      </View>
      {count > 0 && (
        <View style={strong && [styles.strong, { borderColor: colors.primary, borderRadius: radii.card + 2 }]}>
          <ListGroup>{children}</ListGroup>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  count: { minWidth: 32, textAlign: 'center', borderRadius: 16, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  strong: { borderWidth: 2 },
});
