import { Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

export function SectionHeading({ children }: { children: string }) {
  const { colors, typography } = useTheme();

  return (
    <Text accessibilityRole="header" style={[typography.section, { color: colors.text }]}>
      {children}
    </Text>
  );
}
