// WCAG contrast uses opaque sRGB relative luminance; `__tests__/theme.test.ts` checks
// every pair. Borders are for controls (3:1); hairlines only decorate cards.
export const colors = {
  light: {
    background: '#F7F6FD',
    surface: '#FFFFFF',
    sheet: '#FBFAFF',
    button: '#3B30B8',
    onButton: '#FFFFFF',
    text: '#17143A',
    mutedText: '#625E84',
    primary: '#3B30B8',
    onPrimary: '#FFFFFF',
    danger: '#B42B3A',
    onDanger: '#FFFFFF',
    dangerText: '#A32032',
    border: '#857FAE',
    hairline: '#E8E6F6',
    taken: '#DDF4EA',
    onTaken: '#0F6248',
    pending: '#FFEFD6',
    onPending: '#754600',
    missed: '#FFE4E0',
    onMissed: '#97291D',
    skipped: '#ECEAF6',
    onSkipped: '#4B4670',
    accent: '#6D4FE0',
    soft: '#EFEDFB',
    onSoft: '#372BA8',
    missedSurface: '#FFEFED',
    shadow: '#37288C',
  },
  dark: {
    background: '#100E1F',
    surface: '#1D1A36',
    sheet: '#1D1A36',
    button: '#B4A8FF',
    onButton: '#1D1557',
    text: '#F2F0FF',
    mutedText: '#B9B5DA',
    primary: '#B4A8FF',
    onPrimary: '#1D1557',
    danger: '#FFB4BE',
    onDanger: '#3D0817',
    dangerText: '#FFB4BE',
    border: '#7A73A8',
    hairline: '#37325C',
    taken: '#163C31',
    onTaken: '#9BEBCB',
    pending: '#46371B',
    onPending: '#FFD99B',
    missed: '#4C2231',
    onMissed: '#FFC2C9',
    skipped: '#2A2650',
    onSkipped: '#DCD8F8',
    accent: '#B4A8FF',
    soft: '#2A2650',
    onSoft: '#E5E0FF',
    missedSurface: '#3D1B2A',
    shadow: '#000000',
  },
} as const;

// Top to bottom for `screen`, left to right for the others. White text sits on `action`.
export const gradients = {
  light: {
    screen: ['#E7E3FF', '#F4F1FF', '#F7F6FD'],
    action: ['#3B30B8', '#6247D6', '#7C58DC'],
    ring: ['#4338CA', '#7C5CE0', '#FF7A6B'],
    hero: ['#2F25A0', '#4B38BE', '#6D4FE0'],
    coral: ['#FF9A80', '#F6798C', '#D86BB5'],
  },
  dark: {
    screen: ['#221C4A', '#17132F', '#100E1F'],
    action: ['#3B30B8', '#6247D6', '#7C58DC'],
    ring: ['#B4A8FF', '#9C86F5', '#FF9C8E'],
    hero: ['#2F25A0', '#4B38BE', '#6D4FE0'],
    coral: ['#FF9A80', '#F6798C', '#D86BB5'],
  },
} as const;

/** Text on the `hero` and `coral` gradients, the same in both modes. */
export const onHero = '#FFFFFF';
export const onCoral = '#2A0A1E';

// Each file is embedded by the `expo-font` plugin in app.json, which names the
// family after it. A custom face carries its own weight, so never add `fontWeight`.
export const fonts = {
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
  regular: 'PlusJakartaSans_400Regular',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

// Android text sizes and line heights are in scalable units.
export const typography = {
  label: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24 },
  button: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26 },
  hero: { fontFamily: fonts.serif, fontSize: 60, lineHeight: 64 },
  rowName: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 34 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  doseName: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  section: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 34 },
  title: { fontFamily: fonts.serif, fontSize: 40, lineHeight: 48 },
  heading: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 40 },
  caption: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  overline: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, letterSpacing: 0.8 },
} as const;

// The bundled faces have no Devanagari letters. Hindi uses the phone's own font, with
// taller lines for the marks above and below, no letter spacing (it breaks joined
// letters) and no italic.
const system = (fontWeight: '400' | '600' | '700', fontSize: number, lineHeight: number) =>
  ({ fontWeight, fontSize, lineHeight }) as const;

export const devanagariTypography = {
  label: system('700', 17, 28),
  button: system('700', 19, 30),
  hero: system('600', 48, 72),
  rowName: system('600', 26, 40),
  body: system('400', 16, 27),
  doseName: system('700', 18, 30),
  section: system('600', 24, 38),
  title: system('600', 34, 52),
  heading: system('600', 28, 44),
  caption: system('400', 14, 23),
  overline: system('700', 14, 23),
} as const;

// Layout dimensions are in dp.
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radii = { control: 16, card: 24, sheet: 32, pill: 999 } as const;
export const minTouchTarget = 48;
