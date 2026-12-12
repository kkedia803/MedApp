import type { Ref } from 'react';
import { type HostInstance, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  /** `danger` is for confirming something destructive. */
  variant?: 'primary' | 'secondary' | 'danger';
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  ref?: Ref<HostInstance>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  busy = false,
  disabled = false,
  accessibilityLabel,
  ref,
}: Props) {
  const { colors, typography, spacing, radii, minTouchTarget } = useTheme();
  const inactive = busy || disabled;
  const filled = variant !== 'secondary' && !inactive;
  const fill = variant === 'danger' ? colors.danger : colors.primary;
  const onFill = variant === 'danger' ? colors.onDanger : colors.onPrimary;

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      // Not `onPress={onPress}`: async handlers report their own errors, and nothing awaits them.
      onPress={() => {
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: minTouchTarget,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderRadius: radii.control,
          backgroundColor: filled ? fill : colors.surface,
          borderColor: filled ? fill : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <Text
        style={[
          typography.label,
          styles.label,
          // Disabled text stays at full opacity so it remains readable.
          { color: filled ? onFill : inactive ? colors.mutedText : colors.text },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  label: { textAlign: 'center' },
});
