import { Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

import { Title } from './title';

export function SectionHeading({ children, accent }: { children: string; accent?: string }) {
  return (
    <Title size="section" accent={accent}>
      {children}
    </Title>
  );
}

/** A small capital label over a group of rows. */
export function Overline({ children }: { children: string }) {
  const { colors, typography, spacing } = useTheme();

  return (
    <Text
      accessibilityRole="header"
      style={[
        typography.overline,
        { color: colors.mutedText, textTransform: 'uppercase', paddingHorizontal: spacing.xs },
      ]}>
      {children}
    </Text>
  );
}
