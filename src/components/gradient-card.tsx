import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/use-theme';

type Props = { children: ReactNode; tone?: 'hero' | 'coral'; style?: StyleProp<ViewStyle> };

/** The violet (or, for something missed, coral) feature card. */
export function GradientCard({ children, tone = 'hero', style }: Props) {
  const { gradients, spacing } = useTheme();

  return (
    <View style={[styles.card, { borderRadius: 30, padding: spacing.lg, gap: spacing.sm }, style]}>
      <LinearGradient
        colors={gradients[tone]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.bubble} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', elevation: 4 },
  bubble: {
    position: 'absolute',
    right: -50,
    top: -60,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
});
