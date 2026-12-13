import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/card';
import { Rise } from '@/components/motion';
import { DAY_NAMES, fromDate } from '@/features/medicines/date-time';
import type { WeekDay } from '@/features/today/week';
import { useTheme } from '@/theme/use-theme';

const HEIGHT = 96;

/** How much of each of the last seven days was taken. */
export function WeekBars({ days }: { days: WeekDay[] }) {
  const { colors, gradients, typography } = useTheme();

  return (
    <Card>
      <Rise style={styles.bars}>
        {days.map((day) => {
          const date = fromDate(day.date);
          const name = DAY_NAMES[(date.getDay() + 6) % 7];
          const share = day.due ? day.taken / day.due : 0;
          return (
            <View
              key={day.date}
              accessible
              accessibilityLabel={`${name}: ${day.taken} of ${day.due} taken`}
              style={styles.day}>
              <View style={[styles.track, { backgroundColor: colors.soft }]}>
                {share > 0 && (
                  <LinearGradient
                    colors={day.result === 'missed' ? gradients.coral : gradients.action}
                    style={[styles.bar, { height: Math.max(share * HEIGHT, 12) }]}
                  />
                )}
              </View>
              <Text
                maxFontSizeMultiplier={1.3}
                style={[typography.caption, { color: day.result === 'missed' ? colors.dangerText : colors.mutedText }]}>
                {day.result === 'missed' ? `${name.slice(0, 1)} !` : name.slice(0, 1)}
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
