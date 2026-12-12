import { type ReactNode } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { useAuth } from '@/features/auth/auth-provider';

import { dosesToday } from './dose-rules';
import { MemberDoses } from './member-doses';
import { useDoses, useNow } from './use-doses';

type Props = {
  groupId: string;
  memberId: string;
  /** Shown above the rows, whether or not they have loaded. */
  heading: ReactNode;
  /** Shown under "No doses today." */
  empty?: ReactNode;
};

/** Loads and shows one member's doses for today. Key it by group and member. */
export function TodaysDoses(props: Props) {
  const { profile } = useAuth();
  // Gone for a moment while signing out.
  if (!profile) return null;
  return <Doses {...props} viewerId={profile.id} timezone={profile.timezone} />;
}

type ViewerProps = Props & { viewerId: string; timezone: string };

function Doses({ groupId, memberId, heading, empty, viewerId, timezone }: ViewerProps) {
  const { data, failed, queued, refresh, refreshQueue } = useDoses(groupId, viewerId, memberId);
  const now = useNow();
  const member = data?.members.find((each) => each.userId === memberId);

  return (
    <>
      {heading}
      {failed && (
        <>
          <Message tone="error">{"Couldn't load today's doses."}</Message>
          <Button label="Try again" accessibilityLabel="Try loading doses again" onPress={refresh} />
        </>
      )}
      {!data && !failed && <Message>{"Loading today's doses…"}</Message>}
      {data && member && (
        <>
          <MemberDoses
            member={member}
            members={data.members}
            viewer={{ id: viewerId, timezone }}
            doses={data.doses}
            queued={queued}
            now={now}
            onChanged={refresh}
            onQueueChanged={refreshQueue}
          />
          {dosesToday(data.doses, member.userId, member.timezone, now).length === 0 && empty}
        </>
      )}
    </>
  );
}
