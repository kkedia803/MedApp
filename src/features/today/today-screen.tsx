import { router } from 'expo-router';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { SectionHeading } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import { TodaysDoses } from '@/features/doses/todays-doses';
import { useNow } from '@/features/doses/use-doses';
import { GroupTab } from '@/features/groups/group-tab';
import type { Group } from '@/features/groups/groups-api';
import { formatDay, todayIn } from '@/features/medicines/date-time';
import { SetupPrompt } from '@/features/reminders/setup-prompt';

/** The signed-in user's doses for today. Other members follow in task #10. */
export function TodayScreen() {
  return (
    <GroupTab title="Today" empty="Create or join a group to see today's doses.">
      {(group) => <Today key={group.id} group={group} />}
    </GroupTab>
  );
}

function Today({ group }: { group: Group }) {
  const { profile } = useAuth();
  const now = useNow();
  if (!profile) return null;

  return (
    <>
      <Message>{formatDay(todayIn(profile.timezone, new Date(now)))}</Message>
      <SetupPrompt />
      <TodaysDoses
        groupId={group.id}
        memberId={profile.id}
        heading={
          <>
            <SectionHeading>{`You · ${profile.display_name}`}</SectionHeading>
            <Button
              label="View doses"
              accessibilityLabel="View your doses and medicines"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: '/member/[memberId]',
                  params: { memberId: profile.id, groupId: group.id },
                })
              }
            />
          </>
        }
        empty={<Button label="View medicines" onPress={() => router.navigate('/medicines')} />}
      />
    </>
  );
}
