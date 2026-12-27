import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import type { Ref } from 'react';
import { type HostInstance, Pressable, StyleSheet } from 'react-native';

import { useSkySurface } from '@/theme/sky-context';
import { useTheme } from '@/theme/use-theme';

type Props = { icon: AndroidSymbol; label: string; onPress: () => void; ref?: Ref<HostInstance> };

/** A round button named for screen readers. */
export function IconButton({ icon, label, onPress, ref }: Props) {
  const { colors, minTouchTarget } = useTheme();
  // A white round on the sky, whatever the time of day.
  const sky = useSkySurface();

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: minTouchTarget / 2,
          backgroundColor: sky ? '#FFFFFF' : colors.surface,
          shadowColor: colors.shadow,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <SymbolView
        name={{ android: icon }}
        size={24}
        tintColor={sky ? '#372BA8' : colors.text}
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', elevation: 2 },
});
