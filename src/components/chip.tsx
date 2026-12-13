import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

type Props = {
  /** `radio` for one of several, `checkbox` for any number. */
  role?: 'radio' | 'checkbox';
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** A round day of the week. */
  round?: boolean;
  grow?: boolean;
};

/** A pill that is filled when chosen. */
export function Chip({
  role = 'radio',
  label,
  checked,
  onPress,
  disabled = false,
  accessibilityLabel = label,
  round = false,
  grow = false,
}: Props) {
  const { colors, gradients, typography, spacing, radii, minTouchTarget } = useTheme();

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        {
          minHeight: minTouchTarget,
          minWidth: minTouchTarget,
          paddingHorizontal: round ? spacing.sm : spacing.lg,
          borderRadius: radii.pill,
          backgroundColor: colors.surface,
          borderColor: checked ? colors.primary : colors.hairline,
        },
        grow && styles.grow,
      ]}>
      {checked && (
        <LinearGradient
          colors={gradients.action}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radii.pill }]}
        />
      )}
      <Text style={[typography.label, styles.label, { color: checked ? onHero : colors.mutedText }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  return <View style={[styles.row, { gap: spacing.sm }]}>{children}</View>;
}

const styles = StyleSheet.create({
  chip: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  grow: { flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  label: { textAlign: 'center' },
});
