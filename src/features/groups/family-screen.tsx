import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { GradientCard } from '@/components/gradient-card';
import { IconButton } from '@/components/icon-button';
import { Message } from '@/components/message';
import { Pulse, Rise, Shimmer } from '@/components/motion';
import { PillArt } from '@/components/pill-art';
import { ProgressRing } from '@/components/progress-ring';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';
import { dosesToday } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { DAY_NAMES, formatTime, fromDate, timeIn, todayIn } from '@/features/medicines/date-time';
import { onCoral } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { GroupTab } from './group-tab';
import type { Group, Member } from './groups-api';
import { useGroups } from './groups-provider';

type Viewer = { id: string; timezone: string };

/** How everyone in the group is doing today. */
export function FamilyScreen() {
  const { profile } = useAuth();
  const { activeGroup } = useGroups();
  const { spacing } = useTheme();
  if (!profile) return null;
  const viewer = { id: profile.id, timezone: profile.timezone };

  return (
    <GroupTab
      title="Your family"
      accent="family"
      empty="You haven't joined a group yet."
      header={
        <View style={[styles.header, { gap: spacing.md }]}>
          <View style={styles.fill}>
            <Title accent="family">Your family</Title>
            {activeGroup && <Message tone="muted">{activeGroup.name}</Message>}
          </View>
          {activeGroup && (
            <IconButton icon="person_add" label="Invite" onPress={() => router.push('/group/invite')} />
          )}
        </View>
      }
      noGroup={
        <>
          <Button label="Create a group" onPress={() => router.push('/group/create')} />
          <Button label="Join with a code" variant="secondary" onPress={() => router.push('/group/join')} />
        </>
      }>
      {(group) => <Overview key={group.id} group={group} viewer={viewer} />}
    </GroupTab>
  );
}

function Overview({ group, viewer }: { group: Group; viewer: Viewer }) {
  const { data, failed, refresh } = useDoses(group.id, viewer.id);
  const now = useNow();
  const { colors, spacing, typography } = useTheme();
  const manage = (
    <Button label="Manage group" variant="quiet" onPress={() => router.push('/group/manage')} />
  );

  if (!data) {
    return (
      <>
        {failed ? (
          <>
            <Message tone="error">{"Couldn't load your family."}</Message>
            <Button label="Try again" accessibilityLabel="Try loading your family again" onPress={refresh} />
          </>
        ) : (
          <Shimmer style={{ gap: spacing.md }}>
            {[0, 1, 2].map((item) => (
              <View key={item} style={[styles.skeleton, { backgroundColor: colors.soft }]} />
            ))}
          </Shimmer>
        )}
        {manage}
      </>
    );
  }

  const today = (member: Member) => dosesToday(data.doses, member.userId, member.timezone, now);
  const isMe = (member: Member) => member.userId === viewer.id;
  const members = [...data.members].sort(
    (a, b) => Number(isMe(b)) - Number(isMe(a)) || a.name.localeCompare(b.name),
  );
  const needing = members
    .filter((member) => !isMe(member))
    .flatMap((member) => {
      const missed = today(member).find((dose) => dose.status === 'missed');
      return missed ? [{ member, dose: missed }] : [];
    });
  const day = DAY_NAMES[(fromDate(todayIn(viewer.timezone, new Date(now))).getDay() + 6) % 7];
  const open = (member: Member) =>
    router.push({
      pathname: '/member/[memberId]',
      params: { memberId: member.userId, groupId: group.id },
    });

  return (
    <>
      <Message tone="muted">
        {needing.length === 0
          ? `${day} · nobody has missed a dose`
          : needing.length === 1
            ? `${day} · one person needs you`
            : `${day} · ${needing.length} people need you`}
      </Message>

      {needing.map(({ member, dose }, index) => (
        <Rise key={member.userId} order={index}>
          <GradientCard tone="coral">
            <View style={[styles.header, { gap: spacing.md }]}>
              <View style={styles.fill}>
                <Text style={[typography.heading, { color: onCoral }]}>{`${member.name} missed a dose`}</Text>
                <Text style={[typography.body, { color: onCoral }]}>
                  {`${dose.medicine} · ${formatTime(timeIn(member.timezone, dose.scheduledAt))}`}
                </Text>
              </View>
              <Pulse>
                <PillArt shape={dose.shape} colour={dose.colour} size={64} />
              </Pulse>
            </View>
            <Button
              label={`Nudge ${member.name}`}
              accessibilityLabel={`Send ${member.name} a nudge`}
              variant="onHero"
              onPress={() => router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } })}
            />
          </GradientCard>
        </Rise>
      ))}

      {members.map((member, index) => (
        <Rise key={member.userId} order={index + needing.length}>
          <MemberRow member={member} you={isMe(member)} doses={today(member)} onPress={() => open(member)} />
        </Rise>
      ))}

      {members.length === 1 && (
        <EmptyState art="box" title="Just you so far" message="Invite someone to see each other's day.">
          <Button label="Invite someone" onPress={() => router.push('/group/invite')} />
        </EmptyState>
      )}
      {manage}
    </>
  );
}

type RowProps = { member: Member; you: boolean; doses: Dose[]; onPress: () => void };

function MemberRow({ member, you, doses, onPress }: RowProps) {
  const { colors, typography, spacing } = useTheme();
  const taken = doses.filter((dose) => dose.status === 'taken').length;
  const next = doses.find((dose) => dose.status === 'pending');
  const missed = doses.some((dose) => dose.status === 'missed');
  const name = you ? `${member.name} · You` : member.name;
  const summary =
    doses.length === 0
      ? 'No doses today'
      : [
          `${taken} of ${doses.length} taken`,
          missed ? 'missed one' : next && `next ${formatTime(timeIn(member.timezone, next.scheduledAt))}`,
        ]
          .filter(Boolean)
          .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${summary}`}
      onPress={onPress}>
      <Card style={[styles.header, { gap: spacing.md }]}>
        <ProgressRing
          size={60}
          progress={doses.length ? taken / doses.length : 0}
          color={missed ? colors.dangerText : colors.primary}>
          <Avatar id={member.userId} name={member.name} size={46} />
        </ProgressRing>
        <View style={styles.fill}>
          <Text style={[typography.doseName, { color: colors.text }]}>{name}</Text>
          <Message tone={missed ? 'error' : 'muted'} style={typography.caption}>
            {summary}
          </Message>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  skeleton: { height: 92, borderRadius: 24 },
});
