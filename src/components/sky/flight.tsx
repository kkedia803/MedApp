import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { PillArt } from '@/components/pill-art';
import { type Look, SWATCHES } from '@/features/medicines/look';

export type Point = { x: number; y: number };
export type FlightPlan = Look & { doseId: string; from: Point; to: Point; size: number };

const CROUCH_MS = 170;
const FLY_MS = 800;
const BURST_MS = 620;
/** After this there is nothing left to draw. */
export const FLIGHT_MS = CROUCH_MS + FLY_MS + BURST_MS;

const TRAIL = Array.from({ length: 8 }, (_, index) => index);
const SPARKS = Array.from({ length: 10 }, (_, index) => (index / 10) * Math.PI * 2);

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

/** The recorded pill flying to its place on the sun path, with a trail and a burst. */
export function Flight({ plan, onDone }: { plan: FlightPlan; onDone: () => void }) {
  const crouch = useSharedValue(0);
  const progress = useSharedValue(0);
  const burst = useSharedValue(0);

  useEffect(() => {
    crouch.set(
      withSequence(
        withTiming(1, { duration: CROUCH_MS, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 120 }),
      ),
    );
    progress.set(
      withDelay(CROUCH_MS, withTiming(1, { duration: FLY_MS, easing: Easing.bezier(0.42, 0.02, 0.45, 1) })),
    );
    burst.set(withDelay(CROUCH_MS + FLY_MS, withTiming(1, { duration: BURST_MS })));
    const done = setTimeout(onDone, FLIGHT_MS);
    return () => clearTimeout(done);
  }, [crouch, progress, burst, onDone]);

  const half = plan.size / 2;
  const pill = useAnimatedStyle(() => {
    const p = progress.get();
    const c = crouch.get();
    const at = along(p, plan.from, plan.to);
    const scale = 1.08 + (34 / plan.size - 1.08) * p;
    return {
      opacity: p < 1 ? 1 : 0,
      transform: [
        { translateX: at.x - half },
        { translateY: at.y - half + c * 26 },
        { rotate: `${p * 430}deg` },
        { scaleX: scale * (1 + c * 0.08) },
        { scaleY: scale * (1 - c * 0.1) },
      ],
    };
  });
  const ring = useAnimatedStyle(() => {
    const b = burst.get();
    return {
      opacity: b > 0 && b < 1 ? 1 - b : 0,
      transform: [{ scale: 0.3 + 1.4 * b }],
    };
  });
  const colour = SWATCHES[plan.colour ?? 'indigo'];

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      {TRAIL.map((index) => (
        <Trail key={index} index={index} progress={progress} plan={plan} colour={colour} />
      ))}
      <Animated.View style={[styles.at, { width: plan.size, height: plan.size }, pill]}>
        <PillArt shape={plan.shape} colour={plan.colour} size={plan.size} />
      </Animated.View>
      <Animated.View style={[styles.ring, { left: plan.to.x - 32, top: plan.to.y - 32 }, ring]} />
      {SPARKS.map((angle) => (
        <Spark key={angle} angle={angle} burst={burst} at={plan.to} />
      ))}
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
  const size = 16 - index * 1.5;
  const style = useAnimatedStyle(() => {
    // Each follows 24ms behind the one before.
    const p = Math.max(0, progress.get() - ((index + 1) * 24) / FLY_MS);
    const at = along(p, plan.from, plan.to);
    return {
      opacity: p > 0 && progress.get() < 1 ? 0.8 - index * 0.08 : 0,
      transform: [{ translateX: at.x - size / 2 }, { translateY: at.y - size / 2 }],
    };
  });
  return (
    <Animated.View
      style={[styles.at, { width: size, height: size, borderRadius: size / 2, backgroundColor: colour }, style]}
    />
  );
}

function Spark({ angle, burst, at }: { angle: number; burst: SharedValue<number>; at: Point }) {
  const style = useAnimatedStyle(() => {
    const b = burst.get();
    const reach = 14 + 40 * b;
    return {
      opacity: b > 0 && b < 1 ? 1 - b : 0,
      transform: [
        { translateX: at.x + Math.cos(angle) * reach - 3 },
        { translateY: at.y + Math.sin(angle) * reach - 3 },
      ],
    };
  });
  return <Animated.View style={[styles.spark, style]} />;
}

const styles = StyleSheet.create({
  at: { position: 'absolute', left: 0, top: 0 },
  ring: { position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#FFE19A' },
  spark: { position: 'absolute', left: 0, top: 0, width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFE19A' },
});
