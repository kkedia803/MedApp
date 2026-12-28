import { type ReactNode, useEffect, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { ease, NEXT_DELAY_MS, NEXT_MS, PRESS_MS, UNDO_FLY_MS } from './timing';
import { useLoop } from './use-loop';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; moving: boolean };

/** Artwork drifting up and down, only while the screen is in front. */
export function Drift({ children, style, moving }: Props) {
  const value = useLoop(2000, moving);
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateY: value.get() * -8 }, { rotate: `${value.get() * 2}deg` }],
  }));
  return <Animated.View style={[style, drift]}>{children}</Animated.View>;
}

/**
 * How a picture arrives: rising a little as a screen opens or the next dose takes
 * over, or appearing where an undone pill has just flown back to.
 */
export type Arrival = 'first' | 'next' | 'back' | 'none';

const ARRIVALS = {
  first: { delay: 0, duration: NEXT_MS, rise: 16 },
  next: { delay: NEXT_DELAY_MS, duration: NEXT_MS, rise: 16 },
  back: { delay: UNDO_FLY_MS, duration: 0, rise: 0 },
  none: { delay: 0, duration: 0, rise: 0 },
};

export function Arrive(props: { children: ReactNode; how: Arrival }) {
  // How it came is settled as it appears: a later change must not move it again.
  const [how] = useState(props.how);
  const { delay, duration, rise } = ARRIVALS[how];
  const away = useSharedValue(how === 'none' ? 0 : 1);

  useEffect(() => {
    if (how === 'none') return;
    away.set(withDelay(delay, withTiming(0, { duration, easing: ease.out })));
  }, [how, delay, duration, away]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - away.get(),
    transform: [{ translateY: rise * away.get() }],
  }));
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

/** The main button giving a little under a thumb. */
export function Squash({ children, moving }: { children: ReactNode; moving: boolean }) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const press = (to: number) => {
    if (moving) scale.set(withTiming(to, { duration: PRESS_MS, easing: ease.out }));
  };

  return (
    <Animated.View
      style={style}
      onTouchStart={() => press(0.97)}
      onTouchEnd={() => press(1)}
      onTouchCancel={() => press(1)}>
      {children}
    </Animated.View>
  );
}

/** One shooting star, once, when the day is finished. */
export function ShootingStar() {
  const value = useSharedValue(0);
  useEffect(() => {
    value.set(withTiming(1, { duration: 760 }));
  }, [value]);
  const style = useAnimatedStyle(() => {
    const p = value.get();
    return {
      opacity: p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0,
      transform: [{ translateX: p * 160 }, { translateY: p * 90 }, { rotate: '29deg' }],
    };
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.star, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  star: {
    position: 'absolute',
    left: 60,
    top: 140,
    width: 70,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
});
