import { useColorScheme } from 'react-native';

import { getTheme } from '.';

/** Theme tokens for the device's current appearance. */
export function useTheme() {
  return getTheme(useColorScheme() === 'dark' ? 'dark' : 'light');
}
