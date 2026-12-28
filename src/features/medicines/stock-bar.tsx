import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { skyInks } from '@/theme/sky';
import { useSkySurface } from '@/theme/sky-context';

/** How much is left, drawn. The words beside it say the same, so it is not read out. */
export function StockBar({ fill, low, moving, delay }: { fill: number; low: boolean; moving: boolean; delay: number }) {
  const inks = skyInks[useSkySurface()?.ink ?? 'dark'];
  const grown = useSharedValue(moving ? 0 : 1);

  useEffect(() => {
    grown.set(moving ? withDelay(delay, withTiming(1, { duration: 500 })) : 1);
  }, [moving, delay, grown]);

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
