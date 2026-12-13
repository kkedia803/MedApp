import type { Ref } from 'react';
import { type HostInstance, type StyleProp, Text, type TextStyle } from 'react-native';

import { fonts } from '@/theme';
import { useTheme } from '@/theme/use-theme';

type Props = {
  children: string;
  /** A part of `children` to set in violet italic. */
  accent?: string;
  ref?: Ref<HostInstance>;
  size?: 'title' | 'heading' | 'section';
  color?: string;
  style?: StyleProp<TextStyle>;
};

export function Title({ children, accent, ref, size = 'title', color, style }: Props) {
  const { colors, typography } = useTheme();
  const at = accent ? children.indexOf(accent) : -1;

  return (
    <Text
      ref={ref}
      accessibilityRole="header"
      style={[typography[size], { color: color ?? colors.text }, style]}>
      {accent && at >= 0 ? (
        <>
          {children.slice(0, at)}
          <Text style={{ fontFamily: fonts.serifItalic, color: color ?? colors.accent }}>{accent}</Text>
          {children.slice(at + accent.length)}
        </>
      ) : (
        children
      )}
    </Text>
  );
}
