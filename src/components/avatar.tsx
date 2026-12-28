import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { fonts } from '@/theme';

const PALETTE = [
  { fill: ['#C9C3FF', '#8F82F0'], text: '#1D1557', tint: '#CFC7FF' },
  { fill: ['#FFD1C7', '#FF8F80'], text: '#4A120C', tint: '#FFB1A3' },
  { fill: ['#BFEBDD', '#62C7A6'], text: '#06372A', tint: '#A7ECC9' },
  { fill: ['#FFE6B8', '#FFC46B'], text: '#4A2C00', tint: '#FFD98C' },
] as const;

/** The same person always gets the same colour. */
const hueOf = (id: string) => [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 4;

/** Dark enough to read on every person's colour. */
export const onTint = '#17143A';
/** One flat colour for a person's page, the same hue as their picture. */
export const tintOf = (id: string) => PALETTE[hueOf(id)].tint;
export const TINTS = PALETTE.map((each) => each.tint);

type Props = { id: string; name: string; size?: number };

/** A person's initial. Decorative: the name is always written beside it. */
export function Avatar({ id, name, size = 44 }: Props) {
  const { fill, text } = PALETTE[hueOf(id)];

  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      <LinearGradient colors={fill} style={StyleSheet.absoluteFill} />
      <Text
        allowFontScaling={false}
        style={{ fontFamily: fonts.bold, fontSize: size * 0.4, color: text }}>
        {name.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
