import { useStrings } from '@/i18n';
import { Message } from '@/components/message';
import type { Member } from '@/features/groups/groups-api';
import { formatDate, todayIn } from '@/features/medicines/date-time';
import type { MarkStatus } from '@/features/reminders/dose-api';

import { DoseRow } from './dose-row';
import { dosesToday } from './dose-rules';
import type { Dose } from './doses-api';

type Props = {
  member: Member;
  members: Member[];
  viewer: { id: string; timezone: string };
  /** Whether the viewer may record this member's doses. */
  canEdit: boolean;
  doses: Dose[];
  queued: ReadonlyMap<string, MarkStatus>;
  now: number;
  onChanged: () => Promise<void>;
  onQueueChanged: () => Promise<void>;
};

/** One member's rows for today, on the date and clock where they are. */
export function MemberDoses({ member, doses, viewer, queued, now, ...shared }: Props) {
  const t = useStrings();
  const today = dosesToday(doses, member.userId, member.timezone, now);

  return (
    <>
      {member.timezone !== viewer.timezone && (
        <Message tone="muted">
          {`${formatDate(todayIn(member.timezone, new Date(now)))}, ${member.timezone}`}
        </Message>
      )}
      {today.length === 0 && <Message>{t.dose.noneToday}</Message>}
      {today.map((dose) => (
        <DoseRow
          key={dose.id}
          dose={dose}
          owner={member}
          viewerId={viewer.id}
          queuedAs={queued.get(dose.id)}
          now={now}
          {...shared}
        />
      ))}
    </>
  );
}
