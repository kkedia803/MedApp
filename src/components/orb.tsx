import { LinearGradient } from 'expo-linear-gradient';
import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/use-theme';

type Props = { icon: AndroidSymbol; tone?: 'hero' | 'coral'; size?: number };

/** A large round icon that stands for what a step is about. */
export function Orb({ icon, tone = 'hero', size = 132 }: Props) {
  const { gradients } = useTheme();

  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.orb, { width: size, height: size, borderRadius: size / 2 }]}>
      <LinearGradient colors={gradients[tone]} style={StyleSheet.absoluteFill} />
      <SymbolView name={{ android: icon }} size={size * 0.44} tintColor="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  orb: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', elevation: 4 },
});
