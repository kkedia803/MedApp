import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { PillArt } from '@/components/pill-art';
import { type Look, SWATCHES } from '@/features/medicines/look';

import { ease, FLY_MS, RING_MS, UNDO_FLY_MS } from './timing';

export type Point = { x: number; y: number };
export type FlightPlan = Look & {
  from: Point;
  to: Point;
  size: number;
  /** An undone pill flying back from its dot. */
  back?: boolean;
};

/** After this there is nothing left to draw. */
export const flightMs = (plan: FlightPlan) => (plan.back ? UNDO_FLY_MS : FLY_MS + RING_MS);

const TRAIL = [1, 2, 3];
const TRAIL_GAP_MS = 30;

/** Where the pill is `p` of the way: a curve that rises before it drops onto the dot. */
function along(p: number, from: Point, to: Point) {
  'worklet';
  const cx = from.x * 0.35 + to.x * 0.65 + (to.x < 195 ? -60 : 60);
  const cy = Math.min(from.y, to.y) - 60;
  const q = 1 - p;
  return {
    x: q * q * from.x + 2 * q * p * cx + p * p * to.x,
    y: q * q * from.y + 2 * q * p * cy + p * p * to.y,
  };
}

/** The recorded pill flying to its place on the sun path, or back from it. */
export function Flight({ plan, onDone }: { plan: FlightPlan; onDone: () => void }) {
  const progress = useSharedValue(plan.back ? 1 : 0);
  const burst = useSharedValue(0);

  useEffect(() => {
    progress.set(
      plan.back
        ? withTiming(0, { duration: UNDO_FLY_MS, easing: ease.out })
        : withTiming(1, { duration: FLY_MS, easing: ease.fly }),
    );
    if (!plan.back) burst.set(withDelay(FLY_MS, withTiming(1, { duration: RING_MS, easing: ease.out })));
    const done = setTimeout(onDone, flightMs(plan));
    return () => clearTimeout(done);
  }, [progress, burst, plan, onDone]);

  const half = plan.size / 2;
  const pill = useAnimatedStyle(() => {
    const p = progress.get();
    const at = along(p, plan.from, plan.to);
    const scale = 1 + (34 / plan.size - 1) * p;
    return {
      // Gone once it has arrived, whichever way it went.
      opacity: (plan.back ? p > 0 : p < 1) ? 1 : 0,
      transform: [
        { translateX: at.x - half },
        { translateY: at.y - half },
        { rotate: `${p * 180}deg` },
        { scale },
      ],
    };
  });
  const ring = useAnimatedStyle(() => {
    const b = burst.get();
    return { opacity: b > 0 && b < 1 ? 1 - b : 0, transform: [{ scale: 0.3 + 1.4 * b }] };
  });
  const colour = SWATCHES[plan.colour ?? 'indigo'];

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      {!plan.back &&
        TRAIL.map((index) => (
          <Trail key={index} index={index} progress={progress} plan={plan} colour={colour} />
        ))}
      <Animated.View style={[styles.at, { width: plan.size, height: plan.size }, pill]}>
        <PillArt shape={plan.shape} colour={plan.colour} size={plan.size} />
      </Animated.View>
      <Animated.View style={[styles.ring, { left: plan.to.x - 32, top: plan.to.y - 32 }, ring]} />
    </View>
  );
}

function Trail(props: {
  index: number;
  progress: SharedValue<number>;
  plan: FlightPlan;
  colour: string;
}) {
  const { index, progress, plan, colour } = props;
  const size = 18 - index * 4;
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, progress.get() - (index * TRAIL_GAP_MS) / FLY_MS);
    const at = along(p, plan.from, plan.to);
    return {
      opacity: p > 0 && progress.get() < 1 ? 0.8 - index * 0.15 : 0,
      transform: [{ translateX: at.x - size / 2 }, { translateY: at.y - size / 2 }],
    };
  });
  return (
    <Animated.View
      style={[styles.at, { width: size, height: size, borderRadius: size / 2, backgroundColor: colour }, style]}
    />
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute', left: 0, top: 0 },
  ring: { position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#FFE19A' },
});
