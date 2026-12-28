// The "Daylight" sky: which one shows, its colours, and the ink that reads on it.
// Plain data, so the contrast test can check every pair.

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type SkyInk = 'dark' | 'white';

export type SkyLook = {
  /** Top to bottom. */
  gradient: readonly [string, string, ...string[]];
  locations: readonly [number, number, ...number[]];
  /** Back, middle, front. Never put dark text on the front one. */
  hills: readonly [string, string, string];
  ink: SkyInk;
};

/** For an "HH:MM" time. */
export function skyPhase(time: string): SkyPhase {
  if (time >= '05:00' && time < '11:00') return 'dawn';
  if (time >= '11:00' && time < '17:00') return 'day';
  if (time >= '17:00' && time < '20:00') return 'dusk';
  return 'night';
}

const look = (
  gradient: SkyLook['gradient'],
  locations: SkyLook['locations'],
  hills: SkyLook['hills'],
  ink: SkyInk,
): SkyLook => ({ gradient, locations, hills, ink });

export const skies: Record<'light' | 'dark', Record<SkyPhase, SkyLook>> = {
  light: {
    dawn: look(['#c9c0ff', '#f7d9ea', '#ffe6cc'], [0, 0.48, 0.8], ['#b8a8ee', '#8c79dc', '#5a48c6'], 'dark'),
    day: look(['#8fb6ff', '#c4d6ff', '#eaf0ff'], [0, 0.5, 0.82], ['#9db0f4', '#7488e6', '#4356c6'], 'dark'),
    dusk: look(
      ['#2f2380', '#5a3196', '#853a90', '#b04f86'],
      [0, 0.42, 0.7, 0.96],
      ['#6b3a96', '#4a2880', '#2a185f'],
      'white',
    ),
    night: look(['#0c0a24', '#1b1650', '#3a2f8e'], [0, 0.45, 0.92], ['#2a2269', '#1e1852', '#130f3d'], 'white'),
  },
  dark: {
    dawn: look(['#1b1640', '#43306e', '#8a5480'], [0, 0.52, 0.9], ['#4a3578', '#33265e', '#221a45'], 'white'),
    day: look(['#121c4a', '#28397c', '#4a5fae'], [0, 0.52, 0.92], ['#34468f', '#253470', '#182450'], 'white'),
    dusk: look(['#1d1650', '#4a2a78', '#83406f'], [0, 0.48, 0.92], ['#4a2a70', '#331f59', '#211541'], 'white'),
    night: look(['#080717', '#141038', '#2a2268'], [0, 0.48, 0.94], ['#211a55', '#171240', '#0f0b2b'], 'white'),
  },
};

/** What text and controls use on a sky with each ink. */
export const skyInks = {
  dark: {
    ink: '#17143a',
    button: '#3b30b8',
    onButton: '#ffffff',
    card: 'rgba(255,255,255,0.82)',
    stockFill: '#4a3dc0',
    low: '#b34a00',
    lowInk: '#7a2f00',
    track: 'rgba(23,20,58,0.16)',
  },
  white: {
    ink: '#ffffff',
    button: '#ffffff',
    onButton: '#2f25a0',
    card: 'rgba(30,22,80,0.66)',
    stockFill: '#b4a8ff',
    low: '#ffb454',
    lowInk: '#ffd08a',
    track: 'rgba(255,255,255,0.26)',
  },
} as const;

/** The two tabs and the medicines handle sit on the front hill, in white. */
export const onHill = '#ffffff';
/** The count of people who need help. */
export const badge = '#b42b3a';

/**
 * The scenery is dimmed so that what can be done stands out: a veil over the sky,
 * stars, sun, clouds and far hills, and a weaker tint on the front hill. A little
 * on a morning or day sky, more on dusk, night and in dark mode.
 */
export const veils = {
  dark: { colour: '#f7f6fd', sky: 0.25, front: 0.08 },
  white: { colour: '#100e1f', sky: 0.4, front: 0.2 },
} as const;

/** `colour` with `share` of `other` mixed in. Both "#rrggbb". */
export function mix(colour: string, other: string, share: number): string {
  const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const from = channels(colour);
  return `#${channels(other)
    .map((to, i) => Math.round(from[i] + (to - from[i]) * share).toString(16).padStart(2, '0'))
    .join('')}`;
}
