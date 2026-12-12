import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Choice } from '@/components/choice';
import { Message } from '@/components/message';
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
};

/** Times of day, each with its own days of the week. */
export function ScheduleEditor({ times, onChange, errors, timeZoneNote, disabled }: Props) {
  const { colors, spacing, radii } = useTheme();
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
          <View
            key={row.key}
            style={{
              gap: spacing.sm,
              padding: spacing.md,
              borderWidth: 1,
              borderRadius: radii.card,
              borderColor: colors.border,
            }}>
            <Message>{name}</Message>
            <Button
              label={shown}
              accessibilityLabel={`${name}, ${row.time ? shown : 'not chosen'}. Change`}
              variant="secondary"
              disabled={disabled}
              onPress={() =>
                DateTimePickerAndroid.open({
                  mode: 'time',
                  value: fromTime(row.time ?? '08:00'),
                  is24Hour: uses24HourClock(),
                  onValueChange: (_event, date) => change(row.key, { time: toTime(date) }),
                })
              }
            />
            {error?.time && <Message tone="error">{error.time}</Message>}

            <Message>Repeat</Message>
            <Choice
              role="radio"
              label="Every day"
              accessibilityLabel={`Every day${which}`}
              checked={row.everyDay}
              disabled={disabled}
              onPress={() => change(row.key, { everyDay: true })}
            />
            <Choice
              role="radio"
              label="Select days"
              accessibilityLabel={`Select days${which}`}
              checked={!row.everyDay}
              disabled={disabled}
              onPress={() => change(row.key, { everyDay: false })}
            />
            {!row.everyDay &&
              DAY_NAMES.map((day, offset) => {
                const number = offset + 1;
                const checked = row.days.includes(number);
                return (
                  <Choice
                    key={day}
                    role="checkbox"
                    label={day}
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
            {error?.days && <Message tone="error">{error.days}</Message>}

            {several && (
              <Button
                label="Remove time"
                accessibilityLabel={`Remove time ${index + 1}`}
                variant="secondary"
                disabled={disabled}
                onPress={() => onChange(times.filter((each) => each.key !== row.key))}
              />
            )}
          </View>
        );
      })}
      <Button
        label="Add time"
        variant="secondary"
        // The database takes at most this many.
        disabled={disabled || times.length >= 24}
        onPress={() => onChange([...times, emptyTime()])}
      />
    </View>
  );
}
