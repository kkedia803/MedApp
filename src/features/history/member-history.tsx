import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useSideBySide } from '@/components/use-large-text';
import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { SectionHeading } from '@/components/section-heading';
import { WeekBars } from '@/features/history/week-bars';
import { weekOf } from '@/features/today/week';
import { StatusBadge } from '@/features/doses/status-badge';
import { useNow } from '@/features/doses/use-doses';
import { formatDay, formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { useLoad } from '@/features/medicines/use-load';
import { onDosesChanged } from '@/features/reminders/events';
import { useTheme } from '@/theme/use-theme';

import { fetchHistory } from './history-api';
import { historyDays, statusAt, streaks } from './history-rules';

/** How many days before today are listed. */
const DAYS_SHOWN = 30;

type Props = {
  groupId: string;
  memberId: string;
  /** The member's: days and times are theirs. */
  timezone: string;
  /** Differs when today's doses change, to load again. */
  changeKey: string;
};

/** One member's streaks and past days. Key it by group and member. */
export function MemberHistory({ groupId, memberId, timezone, changeKey }: Props) {
  const side = useSideBySide('100%');
  const t = useStrings();
  const load = useCallback(
    () => fetchHistory(groupId, memberId, Date.now()),
    [groupId, memberId],
  );
  const { data, failed, reload } = useLoad(load);
  const [open, setOpen] = useState(false);
  const now = useNow();
  const { spacing, typography } = useTheme();

  useFocusEffect(
    useCallback(() => {
      reload();
      return onDosesChanged(() => {
        reload();
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a new `changeKey` reloads
    }, [reload, changeKey]),
  );

  const days = useMemo(() => historyDays(data ?? [], timezone), [data, timezone]);
  const today = todayIn(timezone, new Date(now));
  const earliest = todayIn(timezone, new Date(now - DAYS_SHOWN * 24 * 60 * 60_000));
  const past = days.filter((day) => day.date < today && day.date >= earliest);
  const { current, best } = streaks(days, now);

  return (
    <>
      {data && data.length > 0 && (
        <>
          <SectionHeading accent={t.history.weekAccent}>{t.history.weekHeading}</SectionHeading>
          <WeekBars days={weekOf(data, timezone, now)} />
        </>
      )}
      <SectionHeading>{t.history.heading}</SectionHeading>
      {failed && (
        <>
          <Message tone="error">{t.history.loadFailed}</Message>
          <Button label={t.common.tryAgain} accessibilityLabel={t.history.loadAgain} onPress={reload} />
        </>
      )}
      {!data && !failed && <Message>{t.history.loading}</Message>}
      {data && (
        <>
          <Card>
            <Message style={typography.doseName}>{t.history.current(current)}</Message>
            <Message>{t.history.best(best)}</Message>
            <Message tone="muted" style={typography.caption}>
              {t.history.rule}
            </Message>
          </Card>
          {past.length === 0 ? (
            <Message>{t.history.none}</Message>
          ) : (
            <Button
              label={open ? t.history.hide : t.history.show}
              variant="quiet"
              compact
              onPress={() => setOpen((shown) => !shown)}
            />
          )}
          {open &&
            past.map((day) => (
              <Card key={day.date}>
                <Message style={typography.doseName}>{formatDay(day.date)}</Message>
                {day.doses.map((dose) => (
                  <View key={dose.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }, side.row]}>
                    <Message style={[{ flex: 1 }, side.words]}>
                      {`${formatTime(timeIn(timezone, dose.scheduledAt))} · ${dose.medicine} · ${dose.doseText}`}
                    </Message>
                    {dose.asNeeded ? (
                      <Message tone="muted" style={typography.caption}>
                        {t.asNeeded.heading}
                      </Message>
                    ) : (
                      <StatusBadge status={statusAt(dose, now)} />
                    )}
                  </View>
                ))}
              </Card>
            ))}
          {open && past.length > 0 && (
            <Message tone="muted">{t.history.showing(DAYS_SHOWN)}</Message>
          )}
        </>
      )}
    </>
  );
}
