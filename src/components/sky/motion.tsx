import { type ReactNode, useEffect, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useLoop } from './use-loop';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; moving: boolean };

/** Artwork drifting up and down, only while the screen is in front. */
export function Drift({ children, style, moving }: Props) {
  const value = useLoop(2000, moving);
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateY: value.get() * -10 }, { rotate: `${value.get() * 3}deg` }],
  }));
  return <Animated.View style={[style, drift]}>{children}</Animated.View>;
}

/** How a picture arrives: up from below, or dropped back from above after an undo. */
export type Arrival = 'first' | 'next' | 'back' | 'none';

export function Arrive(props: { children: ReactNode; how: Arrival; delay?: number }) {
  // How it came is settled as it appears: a later change must not move it again.
  const [{ how, delay }] = useState(() => ({ how: props.how, delay: props.delay ?? 0 }));
  const still = how === 'none';
  const from = {
    first: { y: 320, scale: 0.4, turn: -50 },
    next: { y: 180, scale: 0.2, turn: 0 },
    back: { y: -240, scale: 1, turn: -200 },
    none: { y: 0, scale: 1, turn: 0 },
  }[how];
  const away = useSharedValue(still ? 0 : 1);

  useEffect(() => {
    if (still) return;
    const spring = how === 'back' ? { damping: 14, stiffness: 110 } : { damping: 9, stiffness: 140 };
    away.set(withDelay(delay, withSpring(0, spring)));
  }, [still, how, delay, away]);

  const style = useAnimatedStyle(() => {
    const a = away.get();
    return {
      opacity: a > 0.98 && delay > 0 ? 0 : 1,
      transform: [
        { translateY: from.y * a },
        { scale: 1 + (from.scale - 1) * a },
        { rotate: `${from.turn * a}deg` },
      ],
    };
  });
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

/** The main button giving way under a thumb and springing back. */
export function Squash({ children, moving }: { children: ReactNode; moving: boolean }) {
  const x = useSharedValue(1);
  const y = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: x.get() }, { scaleY: y.get() }] }));

  function kick() {
    if (!moving) return;
    x.set(withSequence(withTiming(0.95, { duration: 100 }), withTiming(1.03, { duration: 110 }), withSpring(1)));
    y.set(withSequence(withTiming(0.88, { duration: 100 }), withTiming(1.05, { duration: 110 }), withSpring(1)));
  }

  return (
    <Animated.View style={style} onTouchEnd={kick}>
      {children}
    </Animated.View>
  );
}

const SHOOTING = [
  { x: 40, y: 150 },
  { x: 170, y: 90 },
  { x: 110, y: 260 },
];

/** Three shooting stars, once, when the day is finished. */
export function ShootingStars() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
      {SHOOTING.map((from, index) => (
        <Shooting key={index} {...from} delay={index * 260} />
      ))}
    </View>
  );
}

function Shooting({ x, y, delay }: { x: number; y: number; delay: number }) {
  const value = useSharedValue(0);
  useEffect(() => {
    value.set(withDelay(delay, withTiming(1, { duration: 760 })));
  }, [value, delay]);
  const style = useAnimatedStyle(() => {
    const p = value.get();
    return {
      opacity: p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0,
      transform: [{ translateX: p * 160 }, { translateY: p * 90 }, { rotate: '29deg' }],
    };
  });
  return <Animated.View style={[styles.star, { left: x, top: y }, style]} />;
}

const styles = StyleSheet.create({
  star: { position: 'absolute', width: 70, height: 2, borderRadius: 1, backgroundColor: '#FFFFFF' },
});
