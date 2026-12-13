import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/card';
import { DAY_NAMES, fromDate } from '@/features/medicines/date-time';
import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import type { WeekDay } from './week';

const SAID = { done: 'all recorded', missed: 'a dose was missed', quiet: 'nothing to show' };
const MARK = { done: '✓', missed: '!', quiet: '–' };

/** How each of the last seven days went. The last one is today. */
export function WeekStrip({ days }: { days: WeekDay[] }) {
  const { colors, gradients, typography } = useTheme();

  return (
    <Card style={styles.strip}>
      {days.map((day, index) => {
        const date = fromDate(day.date);
        const name = DAY_NAMES[(date.getDay() + 6) % 7];
        const today = index === days.length - 1;
        const color = today ? onHero : colors.mutedText;
        return (
          <View
            key={day.date}
            accessible
            accessibilityLabel={`${today ? 'Today, ' : ''}${name} ${date.getDate()}: ${SAID[day.result]}`}
            style={styles.day}>
            {today && <LinearGradient colors={gradients.action} style={[StyleSheet.absoluteFill, styles.today]} />}
            <Text maxFontSizeMultiplier={1.3} style={[typography.caption, { color }]}>
              {name.slice(0, 3)}
            </Text>
            <Text maxFontSizeMultiplier={1.3} style={[typography.label, { color: today ? onHero : colors.text }]}>
              {date.getDate()}
            </Text>
            <Text
              maxFontSizeMultiplier={1.3}
              style={[
                typography.label,
                {
                  color: today
                    ? onHero
                    : day.result === 'missed'
                      ? colors.dangerText
                      : day.result === 'done'
                        ? colors.onTaken
                        : colors.mutedText,
                },
              ]}>
              {today && day.result === 'quiet' ? '•' : MARK[day.result]}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 0, padding: 6 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  today: { borderRadius: 18 },
});
