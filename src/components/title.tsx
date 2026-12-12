import type { Ref } from 'react';
import { type HostInstance, Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

export function Title({ children, ref }: { children: string; ref?: Ref<HostInstance> }) {
  const { colors, typography } = useTheme();

  return (
    <Text ref={ref} accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
      {children}
    </Text>
  );
}
