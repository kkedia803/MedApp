import { LinearGradient } from 'expo-linear-gradient';
import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import type { Ref } from 'react';
import { type HostInstance, Pressable, StyleSheet, Text } from 'react-native';

import { onCoral, onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  /**
   * `danger` confirms something destructive; `destructive` leads to that question.
   * `onHero` and `ghost` sit on the violet gradient.
   */
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'destructive' | 'link' | 'onHero' | 'ghost';
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  ref?: Ref<HostInstance>;
  icon?: AndroidSymbol;
  /** Shares a row instead of filling it. */
  compact?: boolean;
  grow?: boolean;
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
}: Props) {
  const { colors, gradients, typography, spacing, radii, minTouchTarget } = useTheme();
  const inactive = busy || disabled;

  const looks = {
    primary: { gradient: gradients.action, text: onHero },
    danger: { gradient: gradients.coral, text: onCoral },
    secondary: { border: colors.primary, text: colors.primary },
    destructive: { border: colors.hairline, text: colors.dangerText },
    quiet: { fill: colors.soft, text: colors.onSoft },
    link: { text: colors.primary },
    onHero: { fill: '#FFFFFF', text: '#2F25A0' },
    ghost: { border: 'rgba(255,255,255,0.7)', fill: 'rgba(255,255,255,0.16)', text: onHero },
  }[variant] as { gradient?: readonly [string, string, string]; border?: string; fill?: string; text: string };

  // Disabled text stays at full opacity so it remains readable.
  const color = inactive ? colors.mutedText : looks.text;
  const gradient = inactive ? undefined : looks.gradient;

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
          minHeight: compact ? minTouchTarget : 52,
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
      {gradient && (
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radii.pill }]}
        />
      )}
      {icon && (
        <SymbolView
          name={{ android: icon }}
          size={20}
          tintColor={color}
          importantForAccessibility="no-hide-descendants"
        />
      )}
      <Text style={[typography.label, styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  grow: { flexGrow: 1 },
  label: { textAlign: 'center', flexShrink: 1 },
});
