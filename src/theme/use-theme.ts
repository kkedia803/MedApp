import { useColorScheme } from 'react-native';

import { useLanguage } from '@/i18n';

import { getTheme } from '.';

/** Theme tokens for the device's current appearance and the app's language. */
export function useTheme() {
  return getTheme(useColorScheme() === 'dark' ? 'dark' : 'light', useLanguage());
}
