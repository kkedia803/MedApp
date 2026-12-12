import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { SectionHeading } from '@/components/section-heading';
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

const count = (days: number) => (days === 1 ? '1 day' : `${days} days`);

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
  const load = useCallback(
    () => fetchHistory(groupId, memberId, Date.now()),
    [groupId, memberId],
  );
  const { data, failed, reload } = useLoad(load);
  const [open, setOpen] = useState(false);
  const now = useNow();
  const { spacing } = useTheme();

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
      <SectionHeading>History</SectionHeading>
      {failed && (
        <>
          <Message tone="error">{"Couldn't load history."}</Message>
          <Button label="Try again" accessibilityLabel="Try loading history again" onPress={reload} />
        </>
      )}
      {!data && !failed && <Message>Loading history…</Message>}
      {data && (
        <>
          <Message>{`Current streak: ${count(current)}`}</Message>
          <Message>{`Best streak: ${count(best)}`}</Message>
          <Message tone="muted">
            A day counts when no dose was missed and at least one was taken.
          </Message>
          {past.length === 0 ? (
            <Message>No earlier doses yet.</Message>
          ) : (
            <Button
              label={open ? 'Hide past days' : 'Show past days'}
              variant="secondary"
              onPress={() => setOpen((shown) => !shown)}
            />
          )}
          {open &&
            past.map((day) => (
              <View key={day.date} style={{ gap: spacing.sm }}>
                <SectionHeading>{formatDay(day.date)}</SectionHeading>
                {day.doses.map((dose) => (
                  <View key={dose.id} style={{ gap: spacing.xs }}>
                    <Message>
                      {`${formatTime(timeIn(timezone, dose.scheduledAt))} · ${dose.medicine} · ${dose.doseText}`}
                    </Message>
                    <StatusBadge status={statusAt(dose, now)} />
                  </View>
                ))}
              </View>
            ))}
          {open && past.length > 0 && (
            <Message tone="muted">{`Showing the last ${DAYS_SHOWN} days.`}</Message>
          )}
        </>
      )}
    </>
  );
}
