import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme/use-theme';

import { useReducedMotion } from './use-reduced-motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  size: number;
  /** 0 to 1. */
  progress: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
};

/** A ring that fills to `progress`, with anything in the middle. */
export function ProgressRing({ size, progress, stroke = 4, color, track, children }: Props) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(0));
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;

  useEffect(() => {
    if (reduced) {
      value.setValue(progress);
      return;
    }
    const animation = Animated.timing(value, {
      toValue: progress,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, value]);

  const offset = value.interpolate({ inputRange: [0, 1], outputRange: [length, 0] });
  const circle = { cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: 'none' };

  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} style={[StyleSheet.absoluteFill, styles.turned]}>
        <Circle {...circle} stroke={track ?? colors.soft} />
        {progress > 0 && (
          <AnimatedCircle
            {...circle}
            stroke={color ?? colors.primary}
            strokeLinecap="round"
            strokeDasharray={`${length} ${length}`}
            strokeDashoffset={offset}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  turned: { transform: [{ rotate: '-90deg' }] },
});
