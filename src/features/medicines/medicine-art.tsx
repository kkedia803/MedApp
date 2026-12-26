import { Image, StyleSheet, View } from 'react-native';

import { PillArt } from '@/components/pill-art';
import type { Look } from './look';
import { useTheme } from '@/theme/use-theme';

type Props = Look & {
  /** The medicine's photo (a link or a file on the phone); the pill picture when missing. */
  photoUri?: string;
  size?: number;
};

/** What stands for a medicine in a list: its photo, else a pill in its shape and colour. */
export function MedicineArt({ photoUri, size = 48, ...look }: Props) {
  const { colors, radii } = useTheme();
  if (!photoUri) return <PillArt shape={look.shape} colour={look.colour} size={size} />;
  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size, borderRadius: radii.control, backgroundColor: colors.soft },
      ]}>
      <Image
        source={{ uri: photoUri }}
        accessibilityIgnoresInvertColors
        // The photo is shown in the list; the medicine's name is already said.
        accessible={false}
        style={{ width: size, height: size }}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: 'hidden' } });
