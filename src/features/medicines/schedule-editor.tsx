import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip, ChipRow } from '@/components/chip';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { useTheme } from '@/theme/use-theme';

import { DAY_NAMES, formatTime, fromTime, toTime, uses24HourClock } from './date-time';
import { emptyTime, type MedicineErrors, type TimeValues } from './medicine-values';

type Props = {
  times: TimeValues[];
  onChange: (times: TimeValues[]) => void;
  errors: MedicineErrors['times'];
  /** Whose clock these times follow. */
  timeZoneNote?: string;
  disabled: boolean;
  /** Whether each time chooses days of the week. */
  weekdays?: boolean;
};

/** Times of day, each with its own days of the week when the medicine repeats weekly. */
export function ScheduleEditor({ times, onChange, errors, timeZoneNote, disabled, weekdays = true }: Props) {
  const { colors, typography, spacing } = useTheme();
  const several = times.length > 1;

  const change = (key: string, changes: Partial<TimeValues>) =>
    onChange(times.map((row) => (row.key === key ? { ...row, ...changes } : row)));

  return (
    <View style={{ gap: spacing.sm }}>
      {timeZoneNote && <Message tone="muted">{timeZoneNote}</Message>}
      {times.map((row, index) => {
        const name = several ? `Time ${index + 1}` : 'Time';
        // Tells TalkBack which time a repeated control belongs to.
        const which = several ? `, time ${index + 1}` : '';
        const shown = row.time ? formatTime(row.time) : 'Choose time';
        const error = errors?.[row.key];
        return (
          <Card key={row.key}>
            <Overline>{name}</Overline>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${row.time ? shown : 'not chosen'}. Change`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() =>
                DateTimePickerAndroid.open({
                  mode: 'time',
                  value: fromTime(row.time ?? '08:00'),
                  is24Hour: uses24HourClock(),
                  onValueChange: (_event, date) => change(row.key, { time: toTime(date) }),
                })
              }
              style={styles.time}>
              <Text style={[typography.title, { color: row.time ? colors.text : colors.primary }]}>
                {shown}
              </Text>
            </Pressable>
            {error?.time && <Message tone="error">{error.time}</Message>}

            {weekdays && (
              <>
              <ChipRow>
                <Chip
                  label="Every day"
                  accessibilityLabel={`Every day${which}`}
                  checked={row.everyDay}
                  disabled={disabled}
                  grow
                  onPress={() => change(row.key, { everyDay: true })}
                />
                <Chip
                  label="Select days"
                  accessibilityLabel={`Select days${which}`}
                  checked={!row.everyDay}
                  disabled={disabled}
                  grow
                  onPress={() => change(row.key, { everyDay: false })}
                />
              </ChipRow>
              {!row.everyDay && (
                <ChipRow>
                  {DAY_NAMES.map((day, offset) => {
                    const number = offset + 1;
                    const checked = row.days.includes(number);
                    return (
                      <Chip
                        key={day}
                        role="checkbox"
                        round
                        label={day.slice(0, 2)}
                        accessibilityLabel={`${day}${which}`}
                        checked={checked}
                        disabled={disabled}
                        onPress={() =>
                          change(row.key, {
                            days: checked
                              ? row.days.filter((each) => each !== number)
                              : [...row.days, number].sort((a, b) => a - b),
                          })
                        }
                      />
                    );
                  })}
                </ChipRow>
              )}
              {error?.days && <Message tone="error">{error.days}</Message>}
              </>
            )}

            {several && (
              <Button
                label="Remove time"
                accessibilityLabel={`Remove time ${index + 1}`}
                variant="destructive"
                compact
                disabled={disabled}
                onPress={() => onChange(times.filter((each) => each.key !== row.key))}
              />
            )}
          </Card>
        );
      })}
      <Button
        label="Add time"
        icon="add"
        variant="secondary"
        // The database takes at most this many.
        disabled={disabled || times.length >= 24}
        onPress={() => onChange([...times, emptyTime()])}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  time: { minHeight: 56, justifyContent: 'center' },
});
