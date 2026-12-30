// Made-up memberships for screen tests: who is in which group.

import type { Member, Membership } from '@/features/groups/groups-api';

/** Members of one group. `shares` is each one's switch; on unless said. */
export function inGroup(
  groupId: string,
  members: Member[],
  shares: Record<string, boolean | null> = {},
): Membership[] {
  return members.map((member, index) => ({
    ...member,
    groupId,
    joinedAt: index,
    shares: member.userId in shares ? shares[member.userId] : true,
  }));
}
