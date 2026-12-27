import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import type { Ref } from 'react';
import { type HostInstance, Pressable, StyleSheet, Text } from 'react-native';

import { useSkySurface } from '@/theme/sky-context';
import { useTheme } from '@/theme/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  /**
   * `danger` confirms something destructive; `destructive` leads to that question.
   */
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'destructive' | 'link';
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  ref?: Ref<HostInstance>;
  icon?: AndroidSymbol;
  /** Shares a row instead of filling it. */
  compact?: boolean;
  grow?: boolean;
  /** The one main thing to do on a sky screen. */
  big?: boolean;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  busy = false,
  disabled = false,
  accessibilityLabel,
  ref,
  icon,
  compact = false,
  grow = false,
  big = false,
}: Props) {
  const { colors, typography, spacing, radii, minTouchTarget } = useTheme();
  const inactive = busy || disabled;
  // On the sky itself, quieter buttons need something to sit on.
  const onSky = useSkySurface()?.bare ? colors.surface : undefined;

  const looks = {
    primary: { fill: colors.button, text: colors.onButton },
    danger: { fill: colors.danger, text: colors.onDanger },
    secondary: { fill: onSky, border: onSky ? colors.hairline : colors.primary, text: colors.primary },
    destructive: { fill: onSky, border: colors.hairline, text: colors.dangerText },
    quiet: { fill: onSky ?? colors.soft, text: onSky ? colors.primary : colors.onSoft },
    link: { fill: onSky, text: colors.primary },
  }[variant] as { fill?: string; border?: string; text: string };

  // Disabled text stays at full opacity so it remains readable.
  const color = inactive ? colors.mutedText : looks.text;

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
          minHeight: big ? 64 : compact ? minTouchTarget : 52,
          paddingHorizontal: compact ? spacing.lg : spacing.xl,
          paddingVertical: spacing.sm,
          gap: spacing.sm,
          borderRadius: radii.pill,
          backgroundColor: inactive ? colors.soft : looks.fill,
          borderColor: inactive ? 'transparent' : (looks.border ?? 'transparent'),
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        grow && styles.grow,
      ]}>
      {icon && (
        <SymbolView
          name={{ android: icon }}
          size={20}
          tintColor={color}
          importantForAccessibility="no-hide-descendants"
        />
      )}
      <Text style={[big ? typography.button : typography.label, styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  grow: { flexGrow: 1 },
  label: { textAlign: 'center', flexShrink: 1 },
});
