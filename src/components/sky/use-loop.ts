import { useEffect } from 'react';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

/**
 * 0 to 1 and back for ever (or 0 to 1 again and again with `reverse` off). Rests at 0
 * while `active` is false, so nothing moves off screen or without animations.
 */
export function useLoop(duration: number, active: boolean, reverse = true) {
  const value = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      cancelAnimation(value);
      value.set(0);
      return;
    }
    value.set(
      withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, reverse),
    );
    return () => cancelAnimation(value);
  }, [active, duration, reverse, value]);

  return value;
}
