import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { PillArt } from '@/components/pill-art';
import type { Look } from '@/features/medicines/look';
import { useTheme } from '@/theme/use-theme';

import { SUN_REACH, SunDisc } from './scenery';
import { useLoop } from './use-loop';

export const PATH_HEIGHT = 150;
/** How long after a tap the flying pill reaches its dot. */
export const LANDING_MS = 970;

/** Where the dose at `index` of `count` sits along the arc, from 0 to 1. */
export const arcSpot = (index: number, count: number) =>
  count < 2 ? 0.5 : 0.1 + (0.8 * index) / (count - 1);

/** A point of the arc on a page `width` wide, from the top of the path's box. */
export function arcPoint(t: number, width: number) {
  'worklet';
  const angle = Math.PI * (1 + t);
  return { x: ((195 + 158 * Math.cos(angle)) * width) / 390, y: 142 + 116 * Math.sin(angle) };
}

export type PathDose = Look & { id: string; state: 'taken' | 'pending' | 'missed' | 'skipped' };

type Props = {
  doses: PathDose[];
  /** The dose the screen is about; none when all are recorded. */
  focus?: string;
  /** Read out for the whole path, and for the button under it. */
  label: string;
  /** The words on the button. */
  count: string;
  onOpen: () => void;
  moving: boolean;
  /** A dose just recorded from here: its dot springs when the pill lands. */
  landing?: string;
};

/** Today as an arc across the sky: a dot for each dose, and how many are taken. */
export function SunPath({ doses, focus, label, count, onOpen, moving, landing }: Props) {
  const { width } = useWindowDimensions();
  const { colors, typography } = useTheme();
  const total = doses.length;
  const size = total <= 5 ? 46 : 28;
  const taken = doses.filter((dose) => dose.state === 'taken').length;
  const filled = total === 0 ? 0 : taken / total;
  const end = arcPoint(filled, 390);

  return (
    <View style={{ height: PATH_HEIGHT }}>
      <Svg
        width={width}
        height={PATH_HEIGHT}
        viewBox={`0 0 390 ${PATH_HEIGHT}`}
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}>
        <Path
          d="M37 142A158 116 0 01353 142"
          fill="none"
          stroke={colors.text}
          strokeOpacity={0.34}
          strokeWidth={2.5}
          strokeDasharray="2 9"
          strokeLinecap="round"
        />
        {total >= 10 && filled > 0 && (
          <Path
            d={`M37 142A158 116 0 01${end.x} ${end.y}`}
            fill="none"
            stroke={colors.text}
            strokeWidth={6}
            strokeLinecap="round"
          />
        )}
      </Svg>
      {total < 10 &&
        doses.map((dose, index) => {
          const at = arcPoint(arcSpot(index, total), width);
          return (
            <Dot
              key={dose.id}
              dose={dose}
              index={index}
              size={size}
              left={at.x - size / 2}
              top={at.y - size / 2}
              focused={dose.id === focus}
              moving={moving}
              landing={dose.id === landing}
              onOpen={onOpen}
            />
          );
        })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => onOpen()}
        style={styles.count}>
        <Text style={[typography.label, { color: colors.text, textAlign: 'center' }]}>{count}</Text>
        <SymbolView
          name={{ android: 'chevron_right' }}
          size={20}
          tintColor={colors.text}
          importantForAccessibility="no-hide-descendants"
        />
      </Pressable>
    </View>
  );
}

type DotProps = {
  dose: PathDose;
  index: number;
  size: number;
  left: number;
  top: number;
  focused: boolean;
  moving: boolean;
  landing: boolean;
  onOpen: () => void;
};

function Dot({ dose, index, size, left, top, focused, moving, landing, onOpen }: DotProps) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const pulse = useLoop(1400, moving && focused, false);
  const big = size > 30;

  useEffect(() => {
    if (!landing || !moving) return;
    scale.set(
      withDelay(
        LANDING_MS,
        withSequence(withTiming(1.9, { duration: 0 }), withSpring(1, { damping: 12, stiffness: 180 })),
      ),
    );
  }, [landing, moving, scale]);

  const sprung = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ring = useAnimatedStyle(() => ({
    opacity: moving ? 0.6 * (1 - pulse.get()) : 0.6,
    transform: [{ scale: 1 + pulse.get() * 0.45 }],
  }));

  return (
    <Animated.View
      entering={moving ? ZoomIn.delay(index * 70) : undefined}
      style={{ position: 'absolute', left, top, width: size, height: size }}>
      {/* The count button says it all; the dots are one more way in by touch. */}
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        hitSlop={(48 - size) / 2 > 0 ? (48 - size) / 2 : 0}
        onPress={() => onOpen()}
        style={styles.fill}>
        {focused && (
          <Animated.View
            style={[styles.ring, { borderRadius: size, borderColor: colors.text }, ring]}
          />
        )}
        <Animated.View style={[styles.fill, sprung]}>
          {dose.state === 'taken' && <View style={[styles.glow, { borderRadius: size }]} />}
          <View
            style={[
              styles.dot,
              {
                borderRadius: size / 2,
                backgroundColor:
                  dose.state === 'missed'
                    ? '#FFE4E0'
                    : dose.state === 'taken'
                      ? '#FFFFFF'
                      : 'rgba(255,255,255,0.8)',
              },
            ]}>
            {dose.state === 'skipped' ? (
              <SymbolView name={{ android: 'remove' }} size={size * 0.55} tintColor="#17143A" />
            ) : big ? (
              <View style={{ opacity: dose.state === 'pending' && !focused ? 0.5 : 1 }}>
                <PillArt shape={dose.shape} colour={dose.colour} size={34} />
              </View>
            ) : null}
          </View>
          {dose.state === 'missed' && (
            <View style={styles.mark}>
              <SymbolView name={{ android: 'priority_high' }} size={14} tintColor="#FFFFFF" />
            </View>
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** The sun at the focus dose's place, travelling along the arc when that changes. */
export function ArcSun({
  t,
  top,
  moon,
  moving,
  delay,
}: {
  /** Where on the arc it stands. */
  t: number;
  /** The top of the path's box. */
  top: number;
  moon: boolean;
  moving: boolean;
  /** Held back while a pill is still on its way. */
  delay: number;
}) {
  const { width } = useWindowDimensions();
  const at = useSharedValue(t);

  useEffect(() => {
    at.set(moving ? withDelay(delay, withSpring(t, { damping: 17, stiffness: 90 })) : t);
  }, [t, moving, delay, at]);

  const style = useAnimatedStyle(() => {
    const point = arcPoint(at.get(), width);
    return { transform: [{ translateX: point.x - SUN_REACH }, { translateY: top + point.y - SUN_REACH }] };
  });

  return (
    <Animated.View style={[styles.sun, style]}>
      <SunDisc moon={moon} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sun: { position: 'absolute', left: 0, top: 0 },
  dot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: {
    position: 'absolute',
    left: -5,
    right: -5,
    top: -5,
    bottom: -5,
    backgroundColor: 'rgba(255,236,180,0.75)',
  },
  ring: { position: 'absolute', left: -5, right: -5, top: -5, bottom: -5, borderWidth: 3 },
  mark: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#B42B3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    position: 'absolute',
    alignSelf: 'center',
    top: 96,
    minHeight: 48,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
