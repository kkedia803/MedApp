import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from './use-reduced-motion';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle> };

/** Fades in while rising, once. `order` staggers neighbours. */
export function Rise({ children, style, order = 0 }: Props & { order?: number }) {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    const animation = Animated.timing(value, {
      toValue: 1,
      duration: 600,
      delay: Math.min(order, 8) * 80,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduced, value, order]);

  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  return (
    <Animated.View style={[style, !reduced && { opacity: value, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

/** A value going 0 → 1 → 0 for ever, or resting at 0 without animations. */
function useLoop(duration: number) {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      value.setValue(0);
      return;
    }
    const step = (toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration: duration / 2,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [reduced, value, duration]);

  return value;
}

/** Artwork drifting gently up and down. */
export function Float({ children, style }: Props) {
  const value = useLoop(4000);
  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const rotate = value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '3deg'] });
  return <Animated.View style={[style, { transform: [{ translateY }, { rotate }] }]}>{children}</Animated.View>;
}

/** Draws the eye to something that needs it. */
export function Pulse({ children, style }: Props) {
  const value = useLoop(2000);
  const scale = value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** A loading placeholder's slow breathing. */
export function Shimmer({ children, style }: Props) {
  const value = useLoop(1600);
  const opacity = value.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] });
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}
