import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useTheme } from '@/theme/use-theme';

type Person = { id: string; name: string };

const SPOTS = Array.from({ length: 9 }, (_, index) => index);
const SPAN = 180;
const FACE = 56;
const FLY_MS = 640;
const STEP_MS = 30;

/** The nudge going: spots of light travel from your picture to theirs, which wobbles. */
export function SentTick({ from, to }: { from: Person; to: Person }) {
  const moving = !useReducedMotion();
  const travel = useSharedValue(moving ? 0 : 1);
  const wobble = useSharedValue(0);
  const { colors } = useTheme();

  useEffect(() => {
    if (!moving) return;
    travel.set(withTiming(1, { duration: FLY_MS + SPOTS.length * STEP_MS, easing: Easing.linear }));
    wobble.set(
      withDelay(
        FLY_MS,
        withSequence(withTiming(10, { duration: 90 }), withTiming(-8, { duration: 90 }), withSpring(0)),
      ),
    );
  }, [moving, travel, wobble]);

  const shake = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.get()}deg` }] }));

  return (
    <View importantForAccessibility="no-hide-descendants" style={styles.row}>
      <Avatar id={from.id} name={from.name} size={FACE} />
      {moving && SPOTS.map((index) => <Spot key={index} index={index} travel={travel} colour={colors.button} />)}
      <Animated.View style={shake}>
        <Avatar id={to.id} name={to.name} size={FACE} />
      </Animated.View>
    </View>
  );
}

function Spot({ index, travel, colour }: { index: number; travel: SharedValue<number>; colour: string }) {
  const style = useAnimatedStyle(() => {
    const total = FLY_MS + SPOTS.length * STEP_MS;
    const raw = Math.min(1, Math.max(0, (travel.get() * total - index * STEP_MS) / FLY_MS));
    const p = raw < 0.5 ? 2 * raw * raw : 1 - 2 * (1 - raw) * (1 - raw);
    return {
      opacity: raw > 0 && raw < 1 ? 1 : 0,
      transform: [{ translateX: p * SPAN }, { translateY: -Math.sin(Math.PI * p) * (10 + (index % 3) * 10) }],
    };
  });
  return <Animated.View style={[styles.spot, { backgroundColor: colour }, style]} />;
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
  spot: { position: 'absolute', left: FACE / 2 - 4, bottom: FACE / 2, width: 8, height: 8, borderRadius: 4 },
});
