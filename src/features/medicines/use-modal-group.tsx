import type { ReactNode } from 'react';

import { strings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import type { Group } from '@/features/groups/groups-api';
import { useGroups } from '@/features/groups/groups-provider';

/**
 * The group a modal was opened for, so that it cannot move to another one while
 * open. `pending` is what to show while the groups are loading or unreadable;
 * with neither, the group is gone.
 */
export function useModalGroup(groupId: string | undefined): {
  group?: Group;
  pending?: ReactNode;
} {
  const { groups, activeGroup, failed, reload } = useGroups();
  const group = groupId ? groups?.find((each) => each.id === groupId) : (activeGroup ?? undefined);

  if (group) return { group };
  if (failed) {
    return {
      pending: (
        <>
          <Message tone="error">{strings().common.loadGroupFailed}</Message>
          <Button label={strings().common.tryAgain} onPress={reload} />
        </>
      ),
    };
  }
  return { pending: groups ? undefined : <Message>{strings().common.loadingGroups}</Message> };
}
