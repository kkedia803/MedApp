import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { idsIn, loadCircle, type Scope, type Viewer } from '@/features/permissions/circle';

import { fetchMedicines } from './medicines-api';
import { useLoad } from './use-load';

/**
 * The medicines of the people a scope covers, and the circle they belong to, reloaded
 * whenever the screen comes to the front.
 */
export function useMedicines(viewer: Viewer, { userId, groupId }: Scope) {
  const { id, name, timezone } = viewer;
  const load = useCallback(async () => {
    const circle = await loadCircle({ id, name, timezone });
    const medicines = await fetchMedicines(idsIn(circle, { userId, groupId }));
    return { circle, members: circle.people, medicines };
  }, [id, name, timezone, userId, groupId]);
  const result = useLoad(load);
  const { reload } = result;

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return result;
}
