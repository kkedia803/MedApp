import { expo } from '../../../app.json';
import { getTheme, fonts, onCoral, onHero, typography } from '..';
import { onTint, TINTS } from '@/components/avatar';
import { badge, mix, onHill, skies, skyInks, skyPhase, veils } from '../sky';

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

/** A see-through colour as it looks over a solid one. */
function over(rgba: string, under: string) {
  const [r, g, b, alpha] = rgba.match(/[\d.]+/g)!.map(Number);
  const below = [1, 3, 5].map((at) => parseInt(under.slice(at, at + 2), 16));
  return `#${[r, g, b]
    .map((channel, i) => Math.round(channel * alpha + below[i] * (1 - alpha)).toString(16).padStart(2, '0'))
    .join('')}`;
}

describe.each(['light', 'dark'] as const)('%s skies', (mode) => {
  const looks = Object.entries(skies[mode]);

  it.each(looks)('reads on the %s sky, its cards and its hills', (_, look) => {
    const inks = skyInks[look.ink];
    const palette = getTheme(look.ink === 'white' ? 'dark' : 'light').colors;
    const [back, middle, front] = look.hills;
    const cards = look.gradient.map((stop) => over(inks.card, stop));
    const pairs = [
      // Text straight on the sky, and on the two hills behind the front one.
      ...look.gradient.map((stop) => [inks.ink, stop]),
      ...(look.ink === 'dark' ? [[inks.ink, middle], [inks.ink, back]] : [[inks.ink, middle]]),
      // The tabs and the handle, on the front hill.
      [onHill, front],
      [inks.onButton, inks.button],
      ...cards.flatMap((card) =>
        [inks.ink, palette.mutedText, palette.dangerText, inks.lowInk].map((text) => [text, card]),
      ),
    ];
    expect(pairs.filter(([text, page]) => contrast(text, page) < 4.5)).toEqual([]);
  });

  it.each(looks)('draws the stock bar clearly against the %s sky', (_, look) => {
    const inks = skyInks[look.ink];
    for (const stop of look.gradient) {
      expect(contrast(inks.stockFill, stop)).toBeGreaterThanOrEqual(1.9);
    }
  });
});

it('keeps sheets and solid buttons readable', () => {
  for (const mode of ['light', 'dark'] as const) {
    const { colors } = getTheme(mode);
    for (const [text, page] of [
      [colors.text, colors.sheet],
      [colors.mutedText, colors.sheet],
      [colors.mutedText, colors.soft],
      [colors.primary, colors.sheet],
      [colors.onButton, colors.button],
      [onHill, badge],
    ]) {
      expect(contrast(text, page)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it('picks the sky by the time of day', () => {
  expect(['04:59', '05:00', '10:59', '11:00', '17:00', '19:59', '20:00', '00:00'].map(skyPhase)).toEqual([
    'night',
    'dawn',
    'dawn',
    'day',
    'dusk',
    'dusk',
    'night',
    'night',
  ]);
});

/** What the eye sees once the veil is over the scenery. */
describe.each(['light', 'dark'] as const)('%s skies, dimmed', (mode) => {
  it.each(Object.entries(skies[mode]))('still reads on the %s sky and its hills', (_, look) => {
    const veil = veils[look.ink];
    const inks = skyInks[look.ink];
    const dim = (colour: string) => mix(colour, veil.colour, veil.sky);
    const front = mix(look.hills[2], veil.colour, veil.front);
    const pairs = [
      ...look.gradient.map((stop) => [inks.ink, dim(stop)]),
      [inks.ink, dim(look.hills[1])],
      [onHill, front],
    ];
    expect(pairs.filter(([text, page]) => contrast(text, page) < 4.5)).toEqual([]);
  });
});

it("reads on every person's colour", () => {
  for (const tint of TINTS) expect(contrast(onTint, tint)).toBeGreaterThanOrEqual(4.5);
});
