import { SymbolView } from 'expo-symbols';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { OnCard } from '@/theme/sky-context';
import { useTheme } from '@/theme/use-theme';

import { Message } from './message';

/** A set of rows on one rounded surface, with a thin line between them. */
export function ListGroup({ children }: { children: ReactNode }) {
  return (
    <OnCard>
      <Rows>{children}</Rows>
    </OnCard>
  );
}

function Rows({ children }: { children: ReactNode }) {
  const { colors, radii } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);

  return (
    <View
      style={{
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline }} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

/** Room for something that is not a plain row, such as a switch or a short note. */
export function ListItem({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 56, justifyContent: 'center' }}>
      {children}
    </View>
  );
}

type RowProps = {
  label: string;
  /** Said at the right, in quieter text. */
  value?: string;
  /** A second line under the label. */
  detail?: string;
  /** Shown in place of the icon, such as a person's picture. */
  leading?: ReactNode;
  /** An Android Material symbol name, shown in a small round badge. */
  icon?: string;
  tone?: 'default' | 'danger';
  /** A pointer at the right edge; on by default for a row that opens something. */
  chevron?: boolean;
  busy?: boolean;
  onPress: () => void;
};

/** One tappable line: a badge, its label, a value and an arrow. At least 56 high. */
export function ListRow(props: RowProps) {
  const { label, value, detail, leading, icon, tone = 'default', chevron = true, busy, onPress } = props;
  const { colors, typography, spacing } = useTheme();
  const danger = tone === 'danger';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, value, detail].filter(Boolean).join(', ')}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      android_ripple={{ color: colors.soft }}
      style={[
        styles.row,
        { minHeight: 56, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.md },
      ]}>
      {leading}
      {icon && (
        <View
          importantForAccessibility="no-hide-descendants"
          style={[styles.badge, { backgroundColor: danger ? colors.missedSurface : colors.soft }]}>
          <SymbolView
            name={{ android: icon as never }}
            size={20}
            tintColor={danger ? colors.dangerText : colors.onSoft}
          />
        </View>
      )}
      <View style={styles.label}>
        <Message style={[typography.label, { color: danger ? colors.dangerText : colors.text }]}>
          {label}
        </Message>
        {detail && (
          <Message tone="muted" style={typography.caption}>
            {detail}
          </Message>
        )}
      </View>
      {value && (
        <Message tone="muted" style={[typography.caption, styles.value]}>
          {value}
        </Message>
      )}
      {chevron && (
        <SymbolView
          name={{ android: 'chevron_right' }}
          size={22}
          tintColor={colors.mutedText}
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  // Both may wrap with very large text, so neither pushes the other out.
  label: { flexShrink: 1, flexGrow: 1, flexBasis: 0 },
  value: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
});
