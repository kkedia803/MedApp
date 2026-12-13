import { expo } from '../../../app.json';
import { getTheme, fonts, onCoral, onHero, typography } from '..';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

describe.each(['light', 'dark'] as const)('%s colours', (mode) => {
  const { colors, gradients } = getTheme(mode);
  const pages = [colors.background, colors.surface, ...gradients.screen];

  it('keep text at 4.5:1 or more', () => {
    const pairs = [
      ...[colors.text, colors.mutedText, colors.primary, colors.dangerText].flatMap((text) =>
        pages.map((page) => [text, page]),
      ),
      [colors.onPrimary, colors.primary],
      [colors.onDanger, colors.danger],
      [colors.onTaken, colors.taken],
      [colors.onPending, colors.pending],
      [colors.onMissed, colors.missed],
      [colors.onSkipped, colors.skipped],
      ...gradients.action.map((stop) => ['#FFFFFF', stop]),
      ...gradients.hero.map((stop) => [onHero, stop]),
      ...gradients.coral.map((stop) => [onCoral, stop]),
      [colors.onSoft, colors.soft],
      [colors.text, colors.missedSurface],
      [colors.dangerText, colors.missedSurface],
      [colors.mutedText, colors.missedSurface],
    ];
    expect(pairs.filter(([text, page]) => contrast(text, page) < 4.5)).toEqual([]);
  });

  it('keep the large italic accent at 3:1 or more', () => {
    for (const page of pages) expect(contrast(colors.accent, page)).toBeGreaterThanOrEqual(3);
  });

  it('keep control borders at 3:1 or more', () => {
    for (const page of [colors.background, colors.surface]) {
      expect(contrast(colors.border, page)).toBeGreaterThanOrEqual(3);
    }
  });
});

it('embeds every font it names', () => {
  const plugin = expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-font');
  const embedded = (plugin?.[1] as { fonts: string[] }).fonts.map((path) =>
    path.split('/').pop()?.replace('.ttf', ''),
  );
  expect(embedded.sort()).toEqual(Object.values(fonts).sort());
});

it('sets a family, never a weight, and no text under 14sp', () => {
  for (const style of Object.values(typography)) {
    expect(Object.values(fonts)).toContain(style.fontFamily);
    expect(style).not.toHaveProperty('fontWeight');
    expect(style.fontSize).toBeGreaterThanOrEqual(14);
  }
});
