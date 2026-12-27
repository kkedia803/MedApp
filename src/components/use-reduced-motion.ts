import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Kept so that a screen opened later does not start moving before the answer arrives. */
let known = false;

/** Whether Android's "Remove animations" is on: show end states and no loops. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(known);

  useEffect(() => {
    const keep = (value: boolean) => {
      known = value;
      setReduced(value);
    };
    AccessibilityInfo.isReduceMotionEnabled()?.then(keep, () => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', keep);
    return () => listener?.remove();
  }, []);

  return reduced;
}
