import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { type AndroidSymbol, SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip, ChipRow } from '@/components/chip';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { useTheme } from '@/theme/use-theme';

import { formatTime, fromTime, toTime, uses24HourClock } from './date-time';
import { emptyTime, type MedicineErrors, NO_TIME, type TimeValues } from './medicine-values';

/** Shortcuts over the times: what is stored is the time, as before. */
const TILES = [
  { key: 'morning', time: '08:00', icon: 'wb_twilight' },
  { key: 'afternoon', time: '14:00', icon: 'light_mode' },
  { key: 'evening', time: '18:00', icon: 'wb_twilight' },
  { key: 'night', time: '21:00', icon: 'bedtime' },
] as const;
const MAX_TIMES = 24;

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
      <View style={[styles.tiles, { gap: spacing.sm }]}>
        {TILES.map(({ key, time, icon }) => {
          const chosen = times.some((row) => row.time === time);
          return (
            <TimeTile
              key={key}
              label={t.form.tiles[key]}
              time={formatTime(time)}
              icon={icon}
              chosen={chosen}
              disabled={disabled || (!chosen && times.length >= MAX_TIMES)}
              onPress={() =>
                onChange(
                  chosen
                    ? times.filter((row) => row.time !== time)
                    : [...times, { ...emptyTime(), time }],
                )
              }
            />
          );
        })}
      </View>
      <Button
        label={t.form.otherTime}
        icon="schedule"
        variant="secondary"
        // The database takes at most this many.
        disabled={disabled || times.length >= MAX_TIMES}
        onPress={() => pick('08:00', (time) => onChange([...times, { ...emptyTime(), time }]))}
      />
      {errors?.[NO_TIME]?.time && <Message tone="error">{errors[NO_TIME].time}</Message>}
      {times.map((row, index) => {
        const name = several ? t.schedule.timeNumber(index + 1) : t.schedule.time;
        // Tells TalkBack which time a repeated control belongs to.
        const which = several ? t.schedule.which(index + 1) : '';
        const shown = row.time ? formatTime(row.time) : t.schedule.choose;
        const error = errors?.[row.key];
        return (
          <Card key={row.key}>
            <Overline>{name}</Overline>
            <View style={[styles.timeRow, { gap: spacing.sm }]}>
              <Text style={[typography.title, styles.time, { color: colors.text }]}>{shown}</Text>
              <Button
                label={t.form.changeTime}
                accessibilityLabel={t.schedule.label(name, row.time ? shown : null)}
                variant="secondary"
                compact
                disabled={disabled}
                onPress={() => pick(row.time ?? '08:00', (time) => change(row.key, { time }))}
              />
            </View>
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
    </View>
  );
}

/** Opens Android's time picker at `from`. */
const pick = (from: string, chosen: (time: string) => void) =>
  DateTimePickerAndroid.open({
    mode: 'time',
    value: fromTime(from),
    is24Hour: uses24HourClock(),
    onValueChange: (_event, date) => chosen(toTime(date)),
  });

type TileProps = {
  label: string;
  time: string;
  icon: AndroidSymbol;
  chosen: boolean;
  disabled: boolean;
  onPress: () => void;
};

/** A common time of day: tap to add it, tap again to take it away. */
function TimeTile({ label, time, icon, chosen, disabled, onPress }: TileProps) {
  const { colors, typography, radii } = useTheme();
  const color = chosen ? colors.onButton : colors.text;

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${label}, ${time}`}
      accessibilityState={{ checked: chosen, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.tile,
        {
          borderRadius: radii.control,
          backgroundColor: chosen ? colors.button : colors.surface,
          borderColor: chosen ? colors.button : colors.hairline,
        },
      ]}>
      <View style={styles.tileName}>
        <SymbolView
          name={{ android: chosen ? 'check' : icon }}
          size={18}
          tintColor={color}
          importantForAccessibility="no-hide-descendants"
        />
        <Text style={[typography.label, { color }]}>{label}</Text>
      </View>
      <Text style={[typography.body, { color }]}>{time}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 64, padding: 12, borderWidth: 1.5 },
  tileName: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  time: { flexShrink: 1 },
});
