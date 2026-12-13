import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Rise } from '@/components/motion';
import { useTheme } from '@/theme/use-theme';

/** The tick that rises when a nudge has gone. */
export function SentTick() {
  const { gradients } = useTheme();

  return (
    <Rise style={styles.center}>
      <View importantForAccessibility="no-hide-descendants" style={styles.circle}>
        <LinearGradient colors={gradients.action} style={StyleSheet.absoluteFill} />
        <SymbolView name={{ android: 'check' }} size={44} tintColor="#FFFFFF" />
      </View>
    </Rise>
  );
}

const styles = StyleSheet.create({
  center: { alignSelf: 'center' },
  circle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
