import type { ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import { OnCard, useSkySurface } from '@/theme/sky-context';
import { useTheme } from '@/theme/use-theme';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle> };

/** A raised white (or navy) panel. */
export function Card({ children, style }: Props) {
  return (
    <OnCard>
      <Surface style={style}>{children}</Surface>
    </OnCard>
  );
}

function Surface({ children, style }: Props) {
  const { colors, spacing, radii } = useTheme();
  const sky = useSkySurface();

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
          // A see-through card would show its own shadow through it.
          elevation: sky ? 0 : 2,
          shadowColor: colors.shadow,
        },
        style,
      ]}>
      {children}
    </View>
  );
}
