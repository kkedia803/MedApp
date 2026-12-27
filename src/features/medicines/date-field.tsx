import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { useTheme } from '@/theme/use-theme';

import { formatDate, fromDate, toDate } from './date-time';

type Props = {
  label: string;
  /** "YYYY-MM-DD", or null for no date. */
  value: string | null;
  onChange: (value: string) => void;
  /** Offers to remove the date. */
  onClear?: () => void;
  earliest?: string;
  error?: string;
  disabled?: boolean;
};

/** A date chosen from the Android calendar. */
export function DateField({ label, value, onChange, onClear, earliest, error, disabled }: Props) {
  const t = useStrings();
  const { colors, typography, spacing, radii } = useTheme();
  const shown = value ? formatDate(value) : t.dateField.none;

  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.dateField.label(label, shown)}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          // The calendar refuses to open on a date before its earliest one.
          const start = value && (!earliest || value >= earliest) ? value : earliest;
          DateTimePickerAndroid.open({
            mode: 'date',
            value: start ? fromDate(start) : new Date(),
            minimumDate: earliest ? fromDate(earliest) : undefined,
            onValueChange: (_event, date) => onChange(toDate(date)),
          });
        }}
        style={[
          styles.field,
          {
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderRadius: radii.control,
            backgroundColor: colors.surface,
            borderColor: error ? colors.dangerText : colors.border,
          },
        ]}>
        <View style={styles.fill}>
          <Message tone="muted" style={typography.caption}>
            {label}
          </Message>
          <Message style={typography.doseName}>{shown}</Message>
        </View>
        <SymbolView
          name={{ android: 'calendar_today' }}
          size={22}
          tintColor={colors.primary}
          importantForAccessibility="no-hide-descendants"
        />
      </Pressable>
      {value && onClear && (
        <Button
          label={t.dateField.clear(label)}
          variant="link"
          compact
          disabled={disabled}
          onPress={onClear}
        />
      )}
      {error && <Message tone="error">{error}</Message>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  fill: { flex: 1 },
});
