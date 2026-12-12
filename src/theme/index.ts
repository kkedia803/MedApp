import { colors, minTouchTarget, radii, spacing, typography } from './tokens';

export * from './tokens';

export function getTheme(mode: 'light' | 'dark') {
  return { colors: colors[mode], typography, spacing, radii, minTouchTarget } as const;
}
