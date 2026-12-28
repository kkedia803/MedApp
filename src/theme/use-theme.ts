import { useColorScheme } from 'react-native';

import { useLanguage } from '@/i18n';

import { getTheme } from '.';
import { skyInks } from './sky';
import { useSkySurface } from './sky-context';

/** Theme tokens for what is behind the component, and the app's language. */
export function useTheme() {
  const device = useColorScheme() === 'dark' ? 'dark' : 'light';
  const sky = useSkySurface();
  const language = useLanguage();
  if (!sky) return getTheme(device, language);

  // A sky's ink decides the palette, not the phone: a night sky is dark in light mode too.
  const theme = getTheme(sky.ink === 'white' ? 'dark' : 'light', language);
  const inks = skyInks[sky.ink];
  return {
    ...theme,
    colors: {
      ...theme.colors,
      surface: inks.card,
      button: inks.button,
      onButton: inks.onButton,
      ...(sky.bare && { text: inks.ink, mutedText: inks.ink, accent: inks.ink, primary: inks.ink }),
    },
  };
}

/** The sky's own colours for what sits on it; off a sky, the ones for the phone's mode. */
export function useInks() {
  const dark = useColorScheme() === 'dark';
  return skyInks[useSkySurface()?.ink ?? (dark ? 'white' : 'dark')];
}
