// WCAG contrast uses opaque sRGB relative luminance. Paired ratios below
// are on background / surface, in that order. Borders are for controls.
export const colors = {
  light: {
    background: '#F6F8F6',
    surface: '#FFFFFF',
    text: '#162B25',      // 13.99:1 / 14.93:1
    mutedText: '#496158', // 6.28:1 / 6.70:1
    primary: '#12614D',   // 6.92:1 / 7.39:1
    onPrimary: '#FFFFFF', // 7.39:1 on primary
    danger: '#A13228',     // 6.55:1 / 6.99:1
    onDanger: '#FFFFFF',   // 6.99:1 on danger
    dangerText: '#8E2B22', // 7.81:1 / 8.34:1
    border: '#74867D',    // 3.61:1 / 3.85:1 (non-text)
    taken: '#D8F3E3',
    onTaken: '#15563A',   // 7.36:1 on taken
    pending: '#FFF0C6',
    onPending: '#684800', // 7.37:1 on pending
    missed: '#FBE3DF',
    onMissed: '#802E24',  // 7.35:1 on missed
    skipped: '#E9E7F2',
    onSkipped: '#4E436A', // 7.36:1 on skipped
  },
  dark: {
    background: '#111B18',
    surface: '#1B2924',
    text: '#F1F6F2',      // 16.09:1 / 13.82:1
    mutedText: '#B3C7BB', // 9.89:1 / 8.50:1
    primary: '#89D9B7',   // 10.62:1 / 9.12:1
    onPrimary: '#103E2E', // 7.24:1 on primary
    danger: '#FFB4A8',     // 10.34:1 / 8.89:1
    onDanger: '#531A13',   // 8.10:1 on danger
    dangerText: '#FFC1B6', // 11.35:1 / 9.76:1
    border: '#80958A',    // 5.52:1 / 4.74:1 (non-text)
    taken: '#214636',
    onTaken: '#AAF0C2',   // 8.00:1 on taken
    pending: '#493C1E',
    onPending: '#FFE096', // 8.39:1 on pending
    missed: '#502E2B',
    onMissed: '#FFC1B6',  // 7.67:1 on missed
    skipped: '#383447',
    onSkipped: '#E2D9FF', // 8.91:1 on skipped
  },
} as const;

// Android text sizes and line heights are in scalable units.
export const typography = {
  label: { fontSize: 18, lineHeight: 24, fontWeight: '500' },
  body: { fontSize: 18, lineHeight: 26, fontWeight: '400' },
  doseName: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  section: { fontSize: 24, lineHeight: 32, fontWeight: '600' },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '700' },
} as const;

// Layout dimensions are in dp.
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radii = { control: 8, card: 12, sheet: 24, pill: 999 } as const;
export const minTouchTarget = 48;
