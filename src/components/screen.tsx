import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/use-theme';

type Props = {
  children: ReactNode;
  centered?: boolean;
  /** Which system insets to pad. Tabs leave the bottom to the tab bar. */
  edges?: Edge[];
};

/** A page: themed background, system insets, and scrolling above the keyboard. */
export function Screen({ children, centered = false, edges }: Props) {
  const { colors, spacing } = useTheme();

  return (
    <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            centered && styles.centered,
            { padding: spacing.lg, gap: spacing.lg },
          ]}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  centered: { justifyContent: 'center' },
});
