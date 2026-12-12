import type { TextStyle, StyleProp } from 'react-native';
import { Text } from 'react-native';

import { useTheme } from '@/theme/use-theme';

type Props = {
  children: string;
  tone?: 'text' | 'muted' | 'error';
  style?: StyleProp<TextStyle>;
};

/** Body text in theme colours. Errors are announced to screen readers. */
export function Message({ children, tone = 'text', style }: Props) {
  const { colors, typography } = useTheme();
  const color =
    tone === 'error' ? colors.dangerText : tone === 'muted' ? colors.mutedText : colors.text;

  return (
    <Text
      accessibilityLiveRegion={tone === 'error' ? 'polite' : 'none'}
      style={[typography.body, { color }, style]}>
      {children}
    </Text>
  );
}
