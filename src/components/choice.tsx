import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

type Props = {
  /** `radio` for one of several, `checkbox` for any number. */
  role: 'radio' | 'checkbox';
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

const MARKS = { radio: ['○', '◉'], checkbox: ['☐', '☑'] } as const;

/** A full-width row that can be ticked. */
export function Choice({
  role,
  label,
  checked,
  onPress,
  disabled = false,
  accessibilityLabel = label,
}: Props) {
  const { colors, typography, spacing, radii, minTouchTarget } = useTheme();

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.row,
        {
          minHeight: minTouchTarget,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: spacing.sm,
          borderRadius: radii.control,
          backgroundColor: colors.surface,
          borderColor: checked ? colors.primary : colors.border,
        },
      ]}>
      <Text
        importantForAccessibility="no"
        style={[typography.label, { color: checked ? colors.primary : colors.mutedText }]}>
        {MARKS[role][checked ? 1 : 0]}
      </Text>
      <Text style={[typography.label, styles.label, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  label: { flex: 1 },
});
