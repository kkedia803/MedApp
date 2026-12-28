import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/components/use-reduced-motion';

import { ease, FADE_MS, SNAP } from './timing';

/** How far or how fast a panel has to be dragged down for it to close. */
export const isSwipeDown = (dy: number, vy: number, height: number) =>
  dy > height * 0.25 || (vy > 0.5 && dy > 8);

type Props = {
  /** `close` slides the panel away; `drag` goes on the part that can be pulled down. */
  children: (close: () => void, drag: object) => ReactNode;
  /** Darkens what shows behind it, fading as the panel moves. */
  scrim: (close: () => void) => ReactNode;
  /** Leaves the route, once the panel is out of sight. */
  onClose: () => void;
  openMs: number;
  closeMs: number;
  /** Handles Android Back inside the panel; returns false to let it close. */
  onBack?: () => boolean;
};

/** A panel that slides up over the screen beneath. Its route has no animation of its own. */
export function SlidePanel({ children, scrim, onClose, openMs, closeMs, onBack }: Props) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  /** How far down the panel is, and how much of it and its scrim show. */
  const away = useSharedValue(reduced ? 0 : height);
  const shown = useSharedValue(reduced ? 0 : 1);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (reduced) {
      away.set(0);
      shown.set(withTiming(1, { duration: FADE_MS, reduceMotion: ReduceMotion.Never }));
    } else {
      shown.set(1);
      away.set(withTiming(0, { duration: openMs, easing: ease.out }));
    }
  }, [away, shown, reduced, openMs]);

  useEffect(() => {
    if (!leaving) return;
    if (reduced) {
      shown.set(withTiming(0, { duration: FADE_MS, reduceMotion: ReduceMotion.Never }));
    } else {
      away.set(withTiming(height, { duration: closeMs, easing: ease.in }));
    }
    const timer = setTimeout(
      () => {
        setLeaving(false);
        onClose();
      },
      reduced ? FADE_MS : closeMs,
    );
    return () => clearTimeout(timer);
  }, [leaving, reduced, away, shown, height, closeMs, onClose]);

  const close = useCallback(() => setLeaving(true), []);

  // Android Back slides it away too.
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (onBack?.()) return true;
        if (!router.canGoBack()) return false;
        close();
        return true;
      });
      return () => back.remove();
    }, [close, onBack]),
  );

  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 8,
        onPanResponderMove: (_event, gesture) => away.set(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_event, gesture) => {
          if (isSwipeDown(gesture.dy, gesture.vy, height)) close();
          else away.set(withSpring(0, SNAP));
        },
        onPanResponderTerminate: () => away.set(withSpring(0, SNAP)),
      }),
    [away, close, height],
  );

  const panel = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: away.get() }],
  }));
  const behind = useAnimatedStyle(() => ({
    opacity: shown.get() * Math.max(0, 1 - away.get() / height),
  }));

  return (
    <View style={styles.fill}>
      <Animated.View style={[StyleSheet.absoluteFill, behind]}>{scrim(close)}</Animated.View>
      <Animated.View style={[styles.fill, panel]} pointerEvents="box-none">
        {children(close, drag.panHandlers)}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
