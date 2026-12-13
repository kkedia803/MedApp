import type { ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/use-theme';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle> };

/** A raised white (or navy) panel. */
export function Card({ children, style }: Props) {
  const { colors, spacing, radii } = useTheme();

  return (
    <View
      style={[
        {
          gap: spacing.md,
          padding: spacing.lg,
          borderRadius: radii.card,
          borderWidth: 1,
          borderColor: colors.hairline,
          backgroundColor: colors.surface,
          elevation: 2,
          shadowColor: colors.shadow,
        },
        style,
      ]}>
      {children}
    </View>
  );
}
