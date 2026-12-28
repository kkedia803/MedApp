import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { ease, NUDGE_MS, RING_MS } from '@/components/sky/timing';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useTheme } from '@/theme/use-theme';

type Person = { id: string; name: string };

const SPAN = 180;
const FACE = 56;

/** The nudge going: a light travels from your picture to theirs, and rings it. */
export function SentTick({ from, to }: { from: Person; to: Person }) {
  const moving = !useReducedMotion();
  const travel = useSharedValue(moving ? 0 : 1);
  const ring = useSharedValue(moving ? 0 : 1);
  const { colors } = useTheme();

  useEffect(() => {
    if (!moving) return;
    travel.set(withTiming(1, { duration: NUDGE_MS, easing: ease.inOut }));
    ring.set(withDelay(NUDGE_MS, withTiming(1, { duration: RING_MS, easing: ease.out })));
  }, [moving, travel, ring]);

  const light = useAnimatedStyle(() => {
    const p = travel.get();
    return {
      opacity: p > 0 && p < 1 ? 1 : 0,
      transform: [{ translateX: p * SPAN }, { translateY: -Math.sin(Math.PI * p) * 20 }],
    };
  });
  const around = useAnimatedStyle(() => {
    const p = ring.get();
    return { opacity: p > 0 && p < 1 ? 1 - p : 0, transform: [{ scale: 1 + p * 0.4 }] };
  });

  return (
    <View importantForAccessibility="no-hide-descendants" style={styles.row}>
      <Avatar id={from.id} name={from.name} size={FACE} />
      <Animated.View style={[styles.spot, { backgroundColor: colors.button }, light]} />
      <View>
        <Avatar id={to.id} name={to.name} size={FACE} />
        <Animated.View style={[styles.ring, { borderColor: colors.button }, around]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: 'center',
    width: SPAN + FACE,
    height: FACE + 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  spot: { position: 'absolute', left: FACE / 2 - 5, bottom: FACE / 2, width: 10, height: 10, borderRadius: 5 },
  ring: { position: 'absolute', width: FACE, height: FACE, borderRadius: FACE / 2, borderWidth: 3 },
});
