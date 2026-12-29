import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Message } from '@/components/message';
import { useTheme } from '@/theme/use-theme';

type Props = {
  title: string;
  points: string[];
  icon: AndroidSymbol;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** One of two choices, saying what it allows. */
export function OptionCard({ title, points, icon, checked, disabled, onPress }: Props) {
  const { colors, typography, spacing, radii } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${points.join('. ')}`}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.card,
        {
          padding: spacing.lg,
          gap: spacing.sm,
          borderRadius: radii.card,
          borderColor: checked ? colors.primary : colors.hairline,
          backgroundColor: checked ? colors.soft : colors.surface,
        },
      ]}>
      <View style={[styles.head, { gap: spacing.md }]}>
        <SymbolView
          name={{ android: icon }}
          size={22}
          tintColor={colors.primary}
          importantForAccessibility="no-hide-descendants"
        />
        <Message style={[typography.label, styles.fill]}>{title}</Message>
        <SymbolView
          name={{ android: checked ? 'radio_button_checked' : 'radio_button_unchecked' }}
          size={26}
          tintColor={checked ? colors.primary : colors.border}
          importantForAccessibility="no-hide-descendants"
        />
      </View>
      {points.map((point) => (
        <View key={point} style={[styles.point, { gap: spacing.sm }]}>
          <SymbolView
            name={{ android: 'check' }}
            size={18}
            tintColor={colors.onTaken}
            importantForAccessibility="no-hide-descendants"
          />
          <Message style={[typography.caption, styles.fill]}>{point}</Message>
        </View>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2 },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  point: { flexDirection: 'row', alignItems: 'flex-start' },
  fill: { flex: 1 },
});
