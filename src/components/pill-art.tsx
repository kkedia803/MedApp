import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { Image, type ImageSourcePropType, StyleSheet, View } from 'react-native';

import type { Colour, Shape } from '@/features/medicines/look';
import { useTheme } from '@/theme/use-theme';

// Each picture has to be named for the bundler to include it.
const ART: Record<Shape, Record<Colour, ImageSourcePropType>> = {
  capsule: {
    indigo: require('../../assets/art/capsule-indigo.png'),
    white: require('../../assets/art/capsule-white.png'),
    coral: require('../../assets/art/capsule-coral.png'),
    amber: require('../../assets/art/capsule-amber.png'),
    green: require('../../assets/art/capsule-green.png'),
    blue: require('../../assets/art/capsule-blue.png'),
  },
  tablet: {
    indigo: require('../../assets/art/tablet-indigo.png'),
    white: require('../../assets/art/tablet-white.png'),
    coral: require('../../assets/art/tablet-coral.png'),
    amber: require('../../assets/art/tablet-amber.png'),
    green: require('../../assets/art/tablet-green.png'),
    blue: require('../../assets/art/tablet-blue.png'),
  },
  softgel: {
    indigo: require('../../assets/art/softgel-indigo.png'),
    white: require('../../assets/art/softgel-white.png'),
    coral: require('../../assets/art/softgel-coral.png'),
    amber: require('../../assets/art/softgel-amber.png'),
    green: require('../../assets/art/softgel-green.png'),
    blue: require('../../assets/art/softgel-blue.png'),
  },
  drops: {
    indigo: require('../../assets/art/drops-indigo.png'),
    white: require('../../assets/art/drops-white.png'),
    coral: require('../../assets/art/drops-coral.png'),
    amber: require('../../assets/art/drops-amber.png'),
    green: require('../../assets/art/drops-green.png'),
    blue: require('../../assets/art/drops-blue.png'),
  },
};

type Props = { shape?: Shape; colour?: Colour; size?: number };

/**
 * A picture of the medicine, decorative since its name is written beside it. With
 * no shape chosen it is a plain symbol: a made-up look could be mistaken for a pill.
 */
export function PillArt({ shape, colour = 'indigo', size = 44 }: Props) {
  const { gradients } = useTheme();

  if (shape) {
    return (
      <Image
        source={ART[shape][colour]}
        style={{ width: size, height: size }}
        importantForAccessibility="no-hide-descendants"
      />
    );
  }
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.plain, { width: size, height: size, borderRadius: size / 2 }]}>
      <LinearGradient colors={gradients.action} style={StyleSheet.absoluteFill} />
      <SymbolView name={{ android: 'medication' }} size={size * 0.55} tintColor="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  plain: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
