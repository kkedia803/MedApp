import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip, ChipRow } from '@/components/chip';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { useTheme } from '@/theme/use-theme';

import { formatTime, fromTime, toTime, uses24HourClock } from './date-time';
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
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const several = times.length > 1;

  const change = (key: string, changes: Partial<TimeValues>) =>
    onChange(times.map((row) => (row.key === key ? { ...row, ...changes } : row)));

  return (
    <View style={{ gap: spacing.sm }}>
      {timeZoneNote && <Message tone="muted">{timeZoneNote}</Message>}
      {times.map((row, index) => {
        const name = several ? t.schedule.timeNumber(index + 1) : t.schedule.time;
        // Tells TalkBack which time a repeated control belongs to.
        const which = several ? t.schedule.which(index + 1) : '';
        const shown = row.time ? formatTime(row.time) : t.schedule.choose;
        const error = errors?.[row.key];
        return (
          <Card key={row.key}>
            <Overline>{name}</Overline>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.schedule.label(name, row.time ? shown : null)}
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
                  label={t.schedule.everyDay}
                  accessibilityLabel={`${t.schedule.everyDay}${which}`}
                  checked={row.everyDay}
                  disabled={disabled}
                  grow
                  onPress={() => change(row.key, { everyDay: true })}
                />
                <Chip
                  label={t.schedule.selectDays}
                  accessibilityLabel={`${t.schedule.selectDays}${which}`}
                  checked={!row.everyDay}
                  disabled={disabled}
                  grow
                  onPress={() => change(row.key, { everyDay: false })}
                />
              </ChipRow>
              {!row.everyDay && (
                <ChipRow>
                  {t.dates.days.map((day, offset) => {
                    const number = offset + 1;
                    const checked = row.days.includes(number);
                    return (
                      <Chip
                        key={day}
                        role="checkbox"
                        round
                        label={t.dates.daysTwo[offset]}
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
                label={t.schedule.removeTime}
                accessibilityLabel={t.schedule.removeTimeNumber(index + 1)}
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
        label={t.schedule.addTime}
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
