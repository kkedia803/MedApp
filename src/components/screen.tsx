import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/use-theme';

type Props = {
  children: ReactNode;
  centered?: boolean;
  /** Which system insets to pad. Tabs leave the bottom to the tab bar. */
  edges?: Edge[];
  /** `hero` fills the page with violet, for the welcome screen. */
  tone?: 'wash' | 'hero';
  /** Buttons that stay at the bottom while the page scrolls. */
  footer?: ReactNode;
};

/** A page: themed wash, system insets, and scrolling above the keyboard. */
export function Screen({ children, centered = false, edges, tone = 'wash', footer }: Props) {
  const { colors, gradients, spacing } = useTheme();
  const hero = tone === 'hero';

  return (
    <View style={[styles.fill, { backgroundColor: hero ? gradients.hero[0] : colors.background }]}>
      <LinearGradient
        colors={hero ? gradients.hero : gradients.screen}
        style={[styles.wash, hero ? styles.full : styles.top]}
      />
      <SafeAreaView edges={edges} style={styles.fill}>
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
          {footer && (
            <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm }}>
              {footer}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wash: { position: 'absolute', left: 0, right: 0, top: 0 },
  top: { height: 420 },
  full: { bottom: 0 },
  content: { flexGrow: 1 },
  centered: { justifyContent: 'center' },
});
