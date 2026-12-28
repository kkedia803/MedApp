import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { mix, type SkyLook, veils } from '@/theme/sky';

import { ease, SUN_MS } from './timing';

import { useLoop } from './use-loop';

/** The sky itself, fading across when the time of day changes. */
export function Sky({ look, still, delay = 0 }: { look: SkyLook; still: boolean; delay?: number }) {
  // The one before stays underneath while the new one fades in.
  const [shown, setShown] = useState({ now: look, before: look });
  if (shown.now !== look) setShown({ now: look, before: shown.now });
  const fill = (each: SkyLook) => (
    <LinearGradient colors={each.gradient} locations={each.locations} style={StyleSheet.absoluteFill} />
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      {fill(shown.before)}
      <Animated.View
        key={shown.now.gradient.join()}
        entering={still ? undefined : FadeIn.duration(SUN_MS).delay(delay).easing(ease.inOut)}
        style={StyleSheet.absoluteFill}>
        {fill(shown.now)}
      </Animated.View>
    </View>
  );
}

/** Half of the sun's box, halo included. */
export const SUN_REACH = 66;

/** The sun, or at night the moon, with its halo. Draws into a box twice SUN_REACH wide. */
export function SunDisc({ moon }: { moon: boolean }) {
  const size = SUN_REACH * 2;
  const halo = moon ? '#dcd7ff' : '#ffecbe';
  return (
    <Svg width={size} height={size} viewBox="0 0 132 132">
      <Defs>
        <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
          <Stop offset="0.5" stopColor={halo} stopOpacity={moon ? 0.35 : 0.75} />
          <Stop offset="1" stopColor={halo} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="disc" cx="38%" cy="32%" r="68%">
          <Stop offset="0" stopColor={moon ? '#ffffff' : '#fffdf2'} />
          <Stop offset="0.55" stopColor={moon ? '#e6e2ff' : '#ffe19a'} />
          <Stop offset="1" stopColor={moon ? '#b9b2f0' : '#ffc163'} />
        </RadialGradient>
      </Defs>
      <Circle cx="66" cy="66" r="64" fill="url(#halo)" />
      <Circle cx="66" cy="66" r="40" fill="url(#disc)" />
    </Svg>
  );
}

/** A sun standing still, its centre at `x`, `y` on a 390 wide page. */
export function Sun({ x, y, moon }: { x: number; y: number; moon: boolean }) {
  const { width } = useWindowDimensions();
  return (
    <View style={{ position: 'absolute', left: (x * width) / 390 - SUN_REACH, top: y - SUN_REACH }}>
      <SunDisc moon={moon} />
    </View>
  );
}

const CLOUD = 'M28 68a24 24 0 01-2-48A34 34 0 0190 18a26 26 0 0134 14 18 18 0 012 36z';

export type CloudSpot = { x: number; y: number; width: number };

export function Clouds({ spots, moving }: { spots: readonly CloudSpot[]; moving: boolean }) {
  return spots.map((spot, index) => <Cloud key={index} {...spot} moving={moving} index={index} />);
}

function Cloud({ x, y, width, moving, index }: CloudSpot & { moving: boolean; index: number }) {
  const screen = useWindowDimensions().width;
  const drift = useLoop(14_000 + index * 2_000, moving);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: moving ? -22 + drift.get() * 50 : 0 }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', left: (x * screen) / 390, top: y }, style]}>
      <Svg width={width} height={(width * 70) / 150} viewBox="0 0 150 70">
        <Path d={CLOUD} fill="#ffffff" fillOpacity={0.72} />
      </Svg>
    </Animated.View>
  );
}

const STARS = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 137.5) % 384,
  y: ((i * i * 17.3 + i * 31) % 520) + 8,
  size: 2 + (i % 2),
}));

/** Twinkles in three groups: three animations rather than thirty-four. */
export function Stars({ moving }: { moving: boolean }) {
  return [0, 1, 2].map((group) => <StarGroup key={group} group={group} moving={moving} />);
}

function StarGroup({ group, moving }: { group: number; moving: boolean }) {
  const { width } = useWindowDimensions();
  const twinkle = useLoop(1_100 + group * 450, moving);
  const style = useAnimatedStyle(() => ({ opacity: 1 - twinkle.get() * 0.75 }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {STARS.filter((_, i) => i % 3 === group).map((star) => (
        <View
          key={`${star.x} ${star.y}`}
          style={{
            position: 'absolute',
            left: (star.x * width) / 390,
            top: star.y,
            width: star.size,
            height: star.size,
            borderRadius: star.size / 2,
            backgroundColor: '#ffffff',
          }}
        />
      ))}
    </Animated.View>
  );
}

/**
 * Three ridges along the bottom, the far two under the veil that dims the scenery.
 * `front` is the height of the nearest one.
 */
export function Hills({ look, front }: { look: SkyLook; front: number }) {
  const { width } = useWindowDimensions();
  const [back, middle, near] = look.hills;
  const veil = veils[look.ink];
  const full = front + 86;
  const ridge = (height: number, colour: string, path: string) => (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 390 ${height}`}
      preserveAspectRatio="none"
      style={styles.ridge}>
      <Path d={path} fill={colour} />
    </Svg>
  );

  return (
    <>
      {ridge(full, back, `M0 34C70 -8 150 0 230 52S340 96 390 78V${full}H0z`)}
      {ridge(full - 8, middle, `M0 158C90 150 190 120 262 66S360 6 390 10V${full - 8}H0z`)}
      <View
        testID="veil"
        style={[StyleSheet.absoluteFill, { backgroundColor: veil.colour, opacity: veil.sky }]}
      />
      {ridge(front, mix(near, veil.colour, veil.front), `M0 34Q195 -22 390 34V${front}H0z`)}
    </>
  );
}

const styles = StyleSheet.create({ ridge: { position: 'absolute', left: 0, bottom: 0 } });
