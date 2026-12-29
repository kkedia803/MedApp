import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';

import { SkyView } from '@/components/sky/sky-view';
import type { SkyPhase } from '@/theme/sky';
import { useTheme } from '@/theme/use-theme';

type Props = {
  children: ReactNode;
  centered?: boolean;
  /** Which system insets to pad. */
  edges?: Edge[];
  /** The welcome screens keep a dawn sky whatever the time. */
  phase?: SkyPhase;
  /** Buttons that stay at the bottom while the page scrolls. */
  footer?: ReactNode;
  /** Off where the top of the page is taken, as by a form's steps. */
  sun?: boolean;
  /** False while another screen is in front: the clouds then rest. */
  active?: boolean;
  /** A flat page with no sky or hills, for managing people and settings. */
  plain?: boolean;
};

/** How much of the bottom is left to the hills when nothing is pinned there. */
const HILL_ROOM = 56;

const CLOUDS = [
  { x: -34, y: 590, width: 130 },
  { x: 268, y: 640, width: 110 },
];

/** A page under the sky: the sun top right, low hills, and scrolling above the keyboard. */
export function Screen({ children, centered = false, edges, phase, footer, sun = true, active, plain }: Props) {
  const { colors } = useTheme();
  const page = (
    <SafeAreaView edges={edges} style={styles.fill}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Body centered={centered} footer={footer} plain={plain}>
          {children}
        </Body>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
  if (plain) return <View style={[styles.fill, { backgroundColor: colors.background }]}>{page}</View>;
  return (
    <SkyView phase={phase} active={active} hills={70} sun={sun ? { x: 344, y: 66 } : undefined} clouds={CLOUDS}>
      {page}
    </SkyView>
  );
}

function Body({ children, centered, footer, plain }: Pick<Props, 'children' | 'centered' | 'footer' | 'plain'>) {
  const { spacing } = useTheme();
  return (
    <>
      <ScrollView
        style={!footer && !plain && styles.room}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          centered && styles.centered,
          { padding: 22, gap: spacing.lg },
        ]}>
        {children}
      </ScrollView>
      {footer && (
        <View style={{ paddingHorizontal: 22, paddingBottom: spacing.md, gap: spacing.sm }}>
          {footer}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  room: { marginBottom: HILL_ROOM },
  content: { flexGrow: 1 },
  centered: { justifyContent: 'center' },
});
