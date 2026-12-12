import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { View } from 'react-native';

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
  const { spacing } = useTheme();
  const shown = value ? formatDate(value) : 'None';

  return (
    <View style={{ gap: spacing.sm }}>
      <Message>{label}</Message>
      <Button
        label={shown}
        accessibilityLabel={`${label}, ${shown}. Change`}
        variant="secondary"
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
      />
      {value && onClear && (
        <Button
          label={`Clear ${label.toLowerCase()} date`}
          variant="secondary"
          disabled={disabled}
          onPress={onClear}
        />
      )}
      {error && <Message tone="error">{error}</Message>}
    </View>
  );
}
