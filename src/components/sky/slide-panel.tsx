import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/components/use-reduced-motion';
import { closeModal } from '@/features/groups/close-modal';

/** How far or how fast a panel has to be dragged down for it to close. */
export const isSwipeDown = (dy: number, vy: number, height: number) =>
  dy > height * 0.25 || (vy > 0.5 && dy > 8);

type Props = {
  /** `close` slides the panel away; `drag` goes on the part that can be pulled down. */
  children: (close: () => void, drag: object) => ReactNode;
  /** Darkens what shows behind it. */
  scrim?: (close: () => void) => ReactNode;
};

const CLOSE_MS = 220;
const SPRING = { damping: 20, stiffness: 160 };

/** A panel that springs up over the screen beneath. Its route has no animation of its own. */
export function SlidePanel({ children, scrim }: Props) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const away = useSharedValue(reduced ? 0 : height);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    away.set(reduced ? 0 : withSpring(0, SPRING));
  }, [away, reduced]);

  useEffect(() => {
    if (!leaving) return;
    away.set(withTiming(height, { duration: CLOSE_MS }));
    const timer = setTimeout(() => closeModal('/today'), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [leaving, away, height]);

  const close = useCallback(() => {
    if (reduced) closeModal('/today');
    else setLeaving(true);
  }, [reduced]);

  // Android Back slides it away too.
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!router.canGoBack()) return false;
        close();
        return true;
      });
      return () => back.remove();
    }, [close]),
  );

  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 8,
        onPanResponderMove: (_event, gesture) => away.set(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_event, gesture) => {
          if (isSwipeDown(gesture.dy, gesture.vy, height)) close();
          else away.set(withSpring(0, SPRING));
        },
        onPanResponderTerminate: () => away.set(withSpring(0, SPRING)),
      }),
    [away, close, height],
  );

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: away.get() }] }));

  return (
    <View style={styles.fill}>
      {scrim?.(close)}
      <Animated.View style={[styles.fill, style]} pointerEvents="box-none">
        {children(close, drag.panHandlers)}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
