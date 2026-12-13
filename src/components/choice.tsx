import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/use-theme';

import { Message } from './message';

type Props = {
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
};

/** An on/off setting: its name, then a switch. */
export function Choice({ label, checked, onPress, disabled }: Props) {
  const { colors, gradients, spacing, minTouchTarget } = useTheme();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.row, { gap: spacing.md, minHeight: minTouchTarget }]}>
      <Message style={styles.label}>{label}</Message>
      <View
        style={[
          styles.track,
          {
            backgroundColor: colors.soft,
            borderColor: checked ? 'transparent' : colors.border,
            alignItems: checked ? 'flex-end' : 'flex-start',
          },
        ]}>
        {checked && <LinearGradient colors={gradients.action} style={StyleSheet.absoluteFill} />}
        <View style={[styles.thumb, { backgroundColor: checked ? '#FFFFFF' : colors.border }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1 },
  track: {
    width: 56,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  thumb: { width: 24, height: 24, borderRadius: 12 },
});
