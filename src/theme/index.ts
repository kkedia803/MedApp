import { colors, gradients, minTouchTarget, radii, spacing, typography } from './tokens';

export * from './tokens';

export function getTheme(mode: 'light' | 'dark') {
  return {
    colors: colors[mode],
    gradients: gradients[mode],
    typography,
    spacing,
    radii,
    minTouchTarget,
  } as const;
}
