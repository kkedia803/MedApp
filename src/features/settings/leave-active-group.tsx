import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { fetchMembers, type Group } from '@/features/groups/groups-api';
import { LeaveGroup } from '@/features/groups/leave-group';
import { useLoad } from '@/features/medicines/use-load';

/**
 * The Group tab's leave flow, for Settings. It is offered once the members are
 * known, so that the warning can say when the group will be deleted. Key it by group.
 */
export function LeaveActiveGroup({ group, onLeft }: { group: Group; onLeft: () => void }) {
  const load = useCallback(() => fetchMembers(group.id), [group.id]);
  const { data: members, reload } = useLoad(load);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (!members) return null;
  return <LeaveGroup group={group} onlyMember={members.length === 1} onLeft={onLeft} />;
}
