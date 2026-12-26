import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useStrings } from '@/i18n';
import { PillArt } from '@/components/pill-art';
import { useReducedMotion } from '@/components/use-reduced-motion';
import type { Dose } from '@/features/doses/doses-api';
import { useTheme } from '@/theme/use-theme';

const SIZE = 260;
const RADIUS = 104;
const STROKE = 22;
/** The arc runs from lower left, over the top, to lower right. */
const START = 150;
const SWEEP = 240;
const LENGTH = (SWEEP / 360) * 2 * Math.PI * RADIUS;
const MARKER = 40;

const AnimatedPath = Animated.createAnimatedComponent(Path);

const point = (degrees: number) => ({
  x: SIZE / 2 + RADIUS * Math.cos((degrees * Math.PI) / 180),
  y: SIZE / 2 + RADIUS * Math.sin((degrees * Math.PI) / 180),
});
const from = point(START);
const to = point(START + SWEEP);
const ARC = `M ${from.x} ${from.y} A ${RADIUS} ${RADIUS} 0 1 1 ${to.x} ${to.y}`;

/**
 * Today's doses round an arc, with how many are taken in the middle. A dose just
 * taken flies up into its place.
 */
export function DayRing({ doses }: { doses: Dose[] }) {
  const t = useStrings();
  const { colors, gradients, typography } = useTheme();
  const reduced = useReducedMotion();
  const takenIds = doses.filter((dose) => dose.status === 'taken').map((dose) => dose.id);
  const taken = takenIds.length;
  const key = takenIds.join();
  const [seen, setSeen] = useState({ key, ids: takenIds });
  const [flying, setFlying] = useState<string | null>(null);
  if (seen.key !== key) {
    setSeen({ key, ids: takenIds });
    setFlying(takenIds.find((id) => !seen.ids.includes(id)) ?? null);
  }
  const [flight] = useState(() => new Animated.Value(0));
  const [fill] = useState(() => new Animated.Value(0));
  const progress = doses.length ? taken / doses.length : 0;

  useEffect(() => {
    if (reduced) {
      fill.setValue(progress);
      return;
    }
    const animation = Animated.timing(fill, {
      toValue: progress,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, fill]);

  useEffect(() => {
    if (!flying || reduced) return;
    flight.setValue(0);
    const animation = Animated.timing(flight, {
      toValue: 1,
      duration: 1100,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => finished && setFlying(null));
    return () => animation.stop();
  }, [flying, reduced, flight]);

  const place = (index: number) => point(START + (SWEEP * (index + 0.5)) / doses.length);
  const dot = (index: number) => ({
    left: place(index).x - MARKER / 2,
    top: place(index).y - MARKER / 2,
  });
  const offset = fill.interpolate({ inputRange: [0, 1], outputRange: [LENGTH, 0] });

  return (
    <View
      accessible
      accessibilityLabel={t.today.ringLabel(taken, doses.length)}
      style={styles.box}>
      <Svg width={SIZE} height={SIZE}>
        <Defs>
          <LinearGradient id="day" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={gradients.ring[2]} />
            <Stop offset="0.6" stopColor={gradients.ring[1]} />
            <Stop offset="1" stopColor={gradients.ring[0]} />
          </LinearGradient>
        </Defs>
        <Path d={ARC} stroke={colors.surface} strokeWidth={STROKE + 14} strokeLinecap="round" fill="none" />
        <Path d={ARC} stroke={colors.soft} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
        {progress > 0 && (
          <AnimatedPath
            d={ARC}
            stroke="url(#day)"
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={`${LENGTH} ${LENGTH}`}
            strokeDashoffset={offset}
            fill="none"
          />
        )}
      </Svg>
      {doses.length <= 8 &&
        doses.map((dose, index) => {
          if (dose.id === flying && !reduced) {
            const end = dot(index);
            return (
              <Animated.View
                key={dose.id}
                style={[
                  styles.marker,
                  end,
                  {
                    transform: [
                      { translateX: flight.interpolate({ inputRange: [0, 1], outputRange: [SIZE / 2 - place(index).x, 0] }) },
                      { translateY: flight.interpolate({ inputRange: [0, 1], outputRange: [SIZE + 60 - place(index).y, 0] }) },
                      { rotate: flight.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
                      { scale: flight.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1.2, 1.7, 1] }) },
                    ],
                  },
                ]}>
                <PillArt shape={dose.shape} colour={dose.colour} size={MARKER} />
              </Animated.View>
            );
          }
          return (
            <View key={dose.id} style={[styles.marker, dot(index)]}>
              {dose.status === 'taken' ? (
                <PillArt shape={dose.shape} colour={dose.colour} size={MARKER} />
              ) : (
                <View
                  style={[
                    styles.empty,
                    dose.status === 'missed'
                      ? { backgroundColor: colors.missed, borderColor: colors.onMissed }
                      : { backgroundColor: colors.surface, borderColor: colors.border, borderStyle: 'dashed' },
                  ]}
                />
              )}
            </View>
          );
        })}
      <View style={styles.centre}>
        <Text maxFontSizeMultiplier={1.3} style={[typography.title, styles.count, { color: colors.text }]}>
          {taken}
          <Text style={[typography.section, { color: colors.mutedText }]}>{`/${doses.length}`}</Text>
        </Text>
        <Text maxFontSizeMultiplier={1.3} style={[typography.caption, { color: colors.mutedText }]}>
          {t.today.dosesTaken}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: SIZE, height: SIZE - 40, alignSelf: 'center' },
  marker: { position: 'absolute', width: MARKER, height: MARKER, alignItems: 'center', justifyContent: 'center' },
  empty: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  centre: { position: 'absolute', left: 0, right: 0, top: 78, alignItems: 'center' },
  count: { fontSize: 64, lineHeight: 72 },
});
