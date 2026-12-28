import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { onHill } from '@/theme/sky';
import { useTheme } from '@/theme/use-theme';

/** How far or how fast a finger has to go up for it to count as a swipe. */
export const isSwipeUp = (dy: number, vy: number) => dy < -40 || (vy < -0.5 && dy < -8);

/** The labelled handle on the hill: tap it, or swipe up, for the medicines. */
export function MedicinesHandle({ label, onOpen }: { label: string; onOpen: () => void }) {
  const { typography } = useTheme();
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy < -8,
        onPanResponderRelease: (_event, gesture) => {
          if (isSwipeUp(gesture.dy, gesture.vy)) onOpen();
        },
      }),
    [onOpen],
  );

  return (
    <View {...responder.panHandlers} style={styles.around}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => onOpen()}
        style={styles.handle}>
        <View style={styles.grab} />
        <View style={styles.row}>
          <SymbolView
            name={{ android: 'keyboard_arrow_up' }}
            size={20}
            tintColor={onHill}
            importantForAccessibility="no-hide-descendants"
          />
          <Text style={[typography.label, styles.label]}>{label}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  around: { alignItems: 'center' },
  handle: { minHeight: 50, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', gap: 4 },
  grab: { width: 46, height: 5, borderRadius: 3, backgroundColor: onHill, opacity: 0.75 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: onHill, textAlign: 'center' },
});
