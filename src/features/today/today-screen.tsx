import { router } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSideBySide } from '@/components/use-large-text';
import { useStrings } from '@/i18n';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { Message } from '@/components/message';
import { Rise, Shimmer } from '@/components/motion';
import { PillArt } from '@/components/pill-art';
import { Overline } from '@/components/section-heading';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';
import { AsNeededList, asNeededToday } from '@/features/doses/as-needed';
import { DoseRow } from '@/features/doses/dose-row';
import { dosesToday } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { GroupTab } from '@/features/groups/group-tab';
import type { Group, Member } from '@/features/groups/groups-api';
import { formatDay, formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { useGroupMedicines } from '@/features/medicines/use-group-medicines';
import { useReloadOn } from '@/features/medicines/use-reload-on';
import { SetupPrompt } from '@/features/reminders/setup-prompt';
import { useTheme } from '@/theme/use-theme';

import { DayRing } from './day-ring';
import { useWeek } from './use-week';
import { WeekStrip } from './week-strip';
import { partOfDay } from './part-of-day';

type Viewer = { id: string; name: string; timezone: string };

/** The viewer's day, and anyone in the family who has missed something. */
export function TodayScreen() {
  const t = useStrings();
  const { profile } = useAuth();
  const { spacing } = useTheme();
  const now = useNow();
  // Gone for a moment while signing out.
  if (!profile) return null;
  const viewer = { id: profile.id, name: profile.display_name, timezone: profile.timezone };
  const hour = Number(timeIn(viewer.timezone, now).slice(0, 2));

  return (
    <GroupTab
      title={t.tabs.today}
      empty={t.today.empty}
      header={
        <View style={[styles.header, { gap: spacing.md }]}>
          <Avatar id={viewer.id} name={viewer.name} size={52} />
          <View style={styles.fill}>
            <Message tone="muted">{t.today.greeting(hour)}</Message>
            <Title size="section">{viewer.name}</Title>
          </View>
          <IconButton
            icon="notifications"
            label={t.today.reminderSettings}
            onPress={() => router.push('/reminders/setup')}
          />
        </View>
      }>
      {(group) => <GroupDoses key={group.id} group={group} viewer={viewer} />}
    </GroupTab>
  );
}

function GroupDoses({ group, viewer }: { group: Group; viewer: Viewer }) {
  const side = useSideBySide();
  const t = useStrings();
  const { data, failed, paused, queued, refresh, refreshQueue, reconnect } = useDoses(
    group.id,
    viewer.id,
  );
  const now = useNow();
  const { colors, spacing, typography } = useTheme();
  const changeKey = data?.doses.map((dose) => `${dose.id} ${dose.status}`).join() ?? '';
  const week = useWeek(group.id, viewer.id, viewer.timezone, changeKey, now);
  const {
    data: loaded,
    failed: medicinesFailed,
    reload: reloadMedicines,
  } = useGroupMedicines(group.id);
  // The doses reload on resume and on live changes: the medicines go with them.
  useReloadOn(data?.loadedAt, reloadMedicines);
  const medicines = loaded?.medicines ?? [];

  const me = data?.members.find((member) => member.userId === viewer.id);
  const today = (member: Member) => dosesToday(data!.doses, member.userId, member.timezone, now);
  const mine = data && me ? today(me) : [];
  const others = data?.members.filter((member) => member.userId !== viewer.id) ?? [];
  const missed = others.flatMap((member) =>
    today(member)
      .filter((dose) => dose.status === 'missed')
      .map((dose) => ({ member, dose })),
  );
  const whenNeeded = me ? asNeededToday(medicines, me, now) : [];
  // Not said until the medicines are known: one may be taken only when needed.
  const nothingToday =
    loaded !== undefined &&
    !medicinesFailed &&
    whenNeeded.length === 0 &&
    data?.members.every((member) => today(member).length === 0);

  const next =
    mine.find((dose) => dose.status === 'pending') ?? mine.find((dose) => dose.status === 'missed');

  // One flat list, so that a row keeps its state as it moves out of "next up".
  const rows: ReactNode[] = [];
  const row = (dose: Dose, hero: boolean) => (
    <DoseRow
      key={dose.id}
      hero={hero}
      dose={dose}
      owner={me!}
      members={data!.members}
      viewerId={viewer.id}
      queuedAs={queued.get(dose.id)}
      now={now}
      onChanged={refresh}
      onQueueChanged={refreshQueue}
    />
  );
  if (next) rows.push(row(next, true));
  let part = '';
  for (const dose of mine) {
    if (dose === next) continue;
    const name = partOfDay(timeIn(viewer.timezone, dose.scheduledAt));
    if (name !== part) {
      part = name;
      rows.push(<Overline key={`part ${name}`}>{t.today.parts[name]}</Overline>);
    }
    rows.push(row(dose, false));
  }

  return (
    <>
      <View style={styles.date}>
        <Message>{formatDay(todayIn(viewer.timezone, new Date(now)))}</Message>
        <Message tone="muted">{group.name}</Message>
      </View>
      <SetupPrompt />
      {paused && data && (
        <Card style={{ borderColor: colors.onPending }}>
          <Message tone="error">
            {t.today.paused(formatTime(timeIn(viewer.timezone, data.loadedAt)))}
          </Message>
          <Button label={t.today.reconnect} variant="quiet" compact onPress={reconnect} />
        </Card>
      )}
      {week && <WeekStrip days={week} />}

      {!data &&
        (failed ? (
          <EmptyState
            art="warning"
            title={t.common.didNotLoad}
            accent={t.common.didNotLoadAccent}
            tone="error"
            message={t.today.loadFailed}>
            <Button label={t.common.tryAgain} accessibilityLabel={t.today.loadAgain} onPress={refresh} />
          </EmptyState>
        ) : (
          <Loading />
        ))}

      {data && nothingToday && (
        <EmptyState art="box" title={t.today.quietTitle} accent={t.today.quietAccent} message={t.today.quiet}>
          <Button label={t.today.viewMedicines} onPress={() => router.navigate('/medicines')} />
        </EmptyState>
      )}

      {data && !nothingToday && (
        <Rise order={1} style={{ gap: spacing.md }}>
          <Title size="section" accent={t.today.yourDayAccent}>
            {t.today.yourDay}
          </Title>
          {mine.length > 0 ? <DayRing doses={mine} /> : <Message>{t.today.noneForYou}</Message>}
          {rows}
        </Rise>
      )}

      {medicinesFailed && (
        <>
          <Message tone="error">{t.medicines.loadFailed}</Message>
          <Button label={t.common.tryAgain} variant="secondary" onPress={reloadMedicines} />
        </>
      )}
      {data && me && whenNeeded.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Overline>{t.asNeeded.heading}</Overline>
          <AsNeededList
            medicines={whenNeeded}
            owner={me}
            members={data.members}
            viewerId={viewer.id}
            doses={data.doses}
            now={now}
            onChanged={refresh}
          />
        </View>
      )}

      {data && missed.length > 0 && (
        <Rise order={2} style={{ gap: spacing.sm }}>
          <Overline>{t.tabs.family}</Overline>
          {missed.map(({ member, dose }) => {
            const time = formatTime(timeIn(member.timezone, dose.scheduledAt));
            return (
              <Card key={dose.id} style={[styles.missed, { backgroundColor: colors.missedSurface }, side.row]}>
                <PillArt shape={dose.shape} colour={dose.colour} size={40} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.today.missedLabel(member.name, dose.medicine, time)}
                  onPress={() =>
                    router.push({
                      pathname: '/member/[memberId]',
                      params: { memberId: member.userId, groupId: group.id },
                    })
                  }
                  style={[styles.fill, side.words]}>
                  <Text style={[typography.doseName, { color: colors.text }]}>{dose.medicine}</Text>
                  <Message tone="error" style={typography.caption}>
                    {t.today.missedLine(member.name, time)}
                  </Message>
                </Pressable>
                <Button
                  label={t.dose.nudge}
                  accessibilityLabel={t.dose.nudgeAbout(member.name, dose.medicine, time)}
                  variant="danger"
                  compact
                  onPress={() =>
                    router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } })
                  }
                />
              </Card>
            );
          })}
        </Rise>
      )}
    </>
  );
}

function Loading() {
  const t = useStrings();
  const { colors, spacing } = useTheme();
  const block = (height: number, round = 24) => (
    <View style={{ height, borderRadius: round, backgroundColor: colors.soft }} />
  );

  return (
    <Fragment>
      <Shimmer style={{ gap: spacing.md }}>
        {block(180, 90)}
        {block(120)}
        {block(72)}
      </Shimmer>
      <Message tone="muted" style={styles.centre}>
        {t.today.loading}
      </Message>
    </Fragment>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  date: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  missed: { flexDirection: 'row', alignItems: 'center' },
  centre: { textAlign: 'center' },
});
