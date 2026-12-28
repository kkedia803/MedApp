import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { BAR_MS, ease } from '@/components/sky/timing';
import { useInks } from '@/theme/use-theme';

/** How much is left, drawn. The words beside it say the same, so it is not read out. */
export function StockBar({ fill, low, moving }: { fill: number; low: boolean; moving: boolean }) {
  const inks = useInks();
  const grown = useSharedValue(moving ? 0 : 1);

  useEffect(() => {
    grown.set(moving ? withTiming(1, { duration: BAR_MS, easing: ease.out }) : 1);
  }, [moving, grown]);

  const style = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, fill)) * 100 * grown.get()}%` }));

  return (
    <View
      testID="stock-bar"
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { backgroundColor: inks.track }]}>
      <Animated.View style={[styles.fill, { backgroundColor: low ? inks.low : inks.stockFill }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
