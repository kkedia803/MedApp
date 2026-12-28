import { StyleSheet, Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import { Card } from '@/components/card';
import { Rise } from '@/components/motion';
import { fromDate } from '@/features/medicines/date-time';
import type { WeekDay } from '@/features/today/week';
import { useTheme } from '@/theme/use-theme';

const HEIGHT = 96;

/** How much of each of the last seven days was taken. */
export function WeekBars({ days }: { days: WeekDay[] }) {
  const t = useStrings();
  const { colors, typography } = useTheme();

  return (
    <Card>
      <Rise style={styles.bars}>
        {days.map((day) => {
          const date = fromDate(day.date);
          const weekday = (date.getDay() + 6) % 7;
          const name = t.dates.days[weekday];
          const initial = t.dates.daysOne[weekday];
          const share = day.due ? day.taken / day.due : 0;
          return (
            <View
              key={day.date}
              accessible
              accessibilityLabel={t.history.barLabel(name, day.taken, day.due)}
              style={styles.day}>
              <View style={[styles.track, { backgroundColor: colors.soft }]}>
                {share > 0 && (
                  <View
                    style={[
                      styles.bar,
                      {
                        height: Math.max(share * HEIGHT, 12),
                        backgroundColor: day.result === 'missed' ? colors.dangerText : colors.button,
                      },
                    ]}
                  />
                )}
              </View>
              <Text
                maxFontSizeMultiplier={1.3}
                style={[typography.caption, { color: day.result === 'missed' ? colors.dangerText : colors.mutedText }]}>
                {day.result === 'missed' ? `${initial} !` : initial}
              </Text>
            </View>
          );
        })}
      </Rise>
    </Card>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row' },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  track: { width: 22, height: HEIGHT, borderRadius: 11, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { borderRadius: 11 },
});
