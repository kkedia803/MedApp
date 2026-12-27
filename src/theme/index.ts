import type { TextStyle } from 'react-native';

import type { Language } from '@/i18n';

import {
  colors,
  devanagariTypography,
  fonts,
  gradients,
  minTouchTarget,
  radii,
  spacing,
  typography,
} from './tokens';

export * from './tokens';

export function getTheme(mode: 'light' | 'dark', language: Language = 'en') {
  const hindi = language === 'hi';
  const text: Record<keyof typeof typography, TextStyle> = hindi ? devanagariTypography : typography;
  /** The violet words in a title. */
  const accent: TextStyle = hindi ? {} : { fontFamily: fonts.serifItalic };
  return {
    colors: colors[mode],
    gradients: gradients[mode],
    typography: text,
    accent,
    spacing,
    radii,
    minTouchTarget,
  } as const;
}
