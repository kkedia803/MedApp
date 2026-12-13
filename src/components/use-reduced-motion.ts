import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether Android's "Remove animations" is on: show end states and no loops. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()?.then(setReduced, () => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => listener?.remove();
  }, []);

  return reduced;
}
