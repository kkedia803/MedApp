import { Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

export function Title({ children }: { children: string }) {
  const { colors, typography } = useTheme();

  return (
    <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
      {children}
    </Text>
  );
}
