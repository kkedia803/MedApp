import { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

/** The system bars' room; none where there is no provider, as in a component test. */
export const useInsets = () => useContext(SafeAreaInsetsContext) ?? NONE;
