import { type ReactNode } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import type { Medicine } from '@/features/medicines/medicines-api';
import { useReloadOn } from '@/features/medicines/use-reload-on';

import { AsNeededList, asNeededToday } from './as-needed';

import { MemberDoses } from './member-doses';
import type { Dose } from './doses-api';
import { useDoses, useNow } from './use-doses';

type Props = {
  groupId: string;
  memberId: string;
  /** Shown above the rows, whether or not they have loaded. */
  heading: ReactNode;
  /** Shown above the heading once loaded, from all the doses read. */
  summary?: (doses: Dose[]) => ReactNode;
  /** The member's medicines, for those taken only when needed. */
  medicines?: Medicine[];
  /** Reloads them: called when the doses are loaded again. */
  reloadMedicines?: () => unknown;
  /** Shown below the rows once loaded. `changeKey` differs when the doses change. */
  footer?: (changeKey: string) => ReactNode;
};

/** Loads and shows one member's doses for today. Key it by group and member. */
export function TodaysDoses(props: Props) {
  const { profile } = useAuth();
  // Gone for a moment while signing out.
  if (!profile) return null;
  return <Doses {...props} viewerId={profile.id} timezone={profile.timezone} />;
}

const noReload = () => {};

type ViewerProps = Props & { viewerId: string; timezone: string };

function Doses({
  groupId,
  memberId,
  heading,
  summary,
  footer,
  medicines = [],
  reloadMedicines = noReload,
  viewerId,
  timezone,
}: ViewerProps) {
  const t = useStrings();
  const { data, failed, queued, refresh, refreshQueue } = useDoses(groupId, viewerId, memberId);
  const now = useNow();
  useReloadOn(data?.loadedAt, reloadMedicines);
  const member = data?.members.find((each) => each.userId === memberId);
  const whenNeeded = member ? asNeededToday(medicines, member, now) : [];

  return (
    <>
      {data && summary?.(data.doses)}
      {heading}
      {failed && (
        <>
          <Message tone="error">{t.today.loadFailed}</Message>
          <Button label={t.common.tryAgain} accessibilityLabel={t.today.loadAgain} onPress={refresh} />
        </>
      )}
      {!data && !failed && <Message>{t.today.loading}</Message>}
      {data && member && (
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
      )}
      {data && member && whenNeeded.length > 0 && (
        <>
          <Overline>{t.asNeeded.heading}</Overline>
          <AsNeededList
            medicines={whenNeeded}
            owner={member}
            members={data.members}
            viewerId={viewerId}
            doses={data.doses}
            now={now}
            onChanged={refresh}
          />
        </>
      )}
      {data && footer?.(data.doses.map((dose) => `${dose.id} ${dose.revision} ${dose.status}`).join())}
    </>
  );
}
