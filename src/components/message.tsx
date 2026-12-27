import type { TextStyle, StyleProp } from 'react-native';
import { Text } from 'react-native';

import { useSkySurface } from '@/theme/sky-context';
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
  // Red does not read on every sky: an error there brings its own card.
  const pill =
    useSkySurface()?.bare && tone === 'error'
      ? { backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 }
      : undefined;

  return (
    <Text
      accessibilityLiveRegion={tone === 'error' ? 'polite' : 'none'}
      style={[typography.body, { color }, pill, style]}>
      {children}
    </Text>
  );
}
