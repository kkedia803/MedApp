import { type ReactNode, useContext } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { SkyContext } from '@/theme/sky-context';
import { useTheme } from '@/theme/use-theme';

import { useReducedMotion } from './use-reduced-motion';

type Props = { children: ReactNode; onClose: () => void };

/** A panel that slides up over the page. Back or a tap outside closes it. */
export function Sheet(props: Props) {
  // A sheet is an ordinary surface, whatever sky it rises over.
  return (
    <SkyContext.Provider value={null}>
      <Panel {...props} />
    </SkyContext.Provider>
  );
}

function Panel({ children, onClose }: Props) {
  const { colors, spacing, radii } = useTheme();
  const reduced = useReducedMotion();
  // The sheet draws to the screen's edge, under Android's navigation bar.
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={reduced ? 'none' : 'slide'}
      onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable accessible={false} onPress={onClose} style={styles.backdrop} />
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: colors.sheet,
              borderTopLeftRadius: radii.sheet,
              borderTopRightRadius: radii.sheet,
              paddingBottom: bottom,
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.hairline }]} />
          <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.md }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16,14,31,0.55)' },
  panel: { maxHeight: '85%' },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginTop: 10 },
});
