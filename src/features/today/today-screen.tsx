import { router } from 'expo-router';
import { Fragment } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { SectionHeading } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import { dosesToday } from '@/features/doses/dose-rules';
import { MemberDoses } from '@/features/doses/member-doses';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { GroupTab } from '@/features/groups/group-tab';
import type { Group, Member } from '@/features/groups/groups-api';
import { formatDay, formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { SetupPrompt } from '@/features/reminders/setup-prompt';

/** Everyone's doses for today in the active group. */
export function TodayScreen() {
  return (
    <GroupTab title="Today" empty="Create or join a group to see today's doses.">
      {(group) => <Today key={group.id} group={group} />}
    </GroupTab>
  );
}

type Viewer = { id: string; name: string; timezone: string };

function Today({ group }: { group: Group }) {
  const { profile } = useAuth();
  // Gone for a moment while signing out.
  if (!profile) return null;
  const viewer = { id: profile.id, name: profile.display_name, timezone: profile.timezone };
  return <GroupDoses group={group} viewer={viewer} />;
}

/** You first, then the others by name. */
const inOrder = (members: Member[], viewerId: string) =>
  [...members].sort(
    (a, b) =>
      Number(b.userId === viewerId) - Number(a.userId === viewerId) || a.name.localeCompare(b.name),
  );

function GroupDoses({ group, viewer }: { group: Group; viewer: Viewer }) {
  const { data, failed, paused, queued, refresh, refreshQueue, reconnect } = useDoses(
    group.id,
    viewer.id,
  );
  const now = useNow();
  const nothingToday = data?.members.every(
    (member) => dosesToday(data.doses, member.userId, member.timezone, now).length === 0,
  );

  return (
    <>
      <Message>{formatDay(todayIn(viewer.timezone, new Date(now)))}</Message>
      <SetupPrompt />
      {paused && data && (
        <>
          <Message tone="error">
            {`Updates paused. Last updated ${formatTime(timeIn(viewer.timezone, data.loadedAt))}.`}
          </Message>
          <Button label="Reconnect" variant="secondary" onPress={reconnect} />
        </>
      )}
      {!data && (
        <>
          <SectionHeading>{`You · ${viewer.name}`}</SectionHeading>
          {failed ? (
            <>
              <Message tone="error">{"Couldn't load today's doses."}</Message>
              <Button
                label="Try again"
                accessibilityLabel="Try loading doses again"
                onPress={refresh}
              />
            </>
          ) : (
            <Message>{"Loading today's doses…"}</Message>
          )}
        </>
      )}
      {data && nothingToday && (
        <>
          <Message>No doses scheduled today.</Message>
          <Button label="View medicines" onPress={() => router.navigate('/medicines')} />
        </>
      )}
      {data &&
        !nothingToday &&
        inOrder(data.members, viewer.id).map((member) => {
          const own = member.userId === viewer.id;
          return (
            <Fragment key={member.userId}>
              <SectionHeading>{own ? `You · ${member.name}` : member.name}</SectionHeading>
              <Button
                label="View doses"
                accessibilityLabel={`View ${own ? 'your' : `${member.name}'s`} doses and medicines`}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/member/[memberId]',
                    params: { memberId: member.userId, groupId: group.id },
                  })
                }
              />
              <MemberDoses
                member={member}
                members={data.members}
                viewer={viewer}
                doses={data.doses}
                queued={queued}
                now={now}
                onChanged={refresh}
                onQueueChanged={refreshQueue}
              />
            </Fragment>
          );
        })}
    </>
  );
}
