import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { fetchMembers } from '@/features/groups/groups-api';

import { fetchMedicines } from './medicines-api';
import { useLoad } from './use-load';

/** A group's members and medicines, reloaded whenever the screen comes to the front. */
export function useGroupMedicines(groupId: string) {
  const load = useCallback(async () => {
    const [members, medicines] = await Promise.all([
      fetchMembers(groupId),
      fetchMedicines(groupId),
    ]);
    return { members, medicines };
  }, [groupId]);
  const result = useLoad(load);
  const { reload } = result;

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return result;
}
