import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { fetchHistory } from '@/features/history/history-api';
import { useLoad } from '@/features/medicines/use-load';

import { weekOf } from './week';

/** One day more than shown, to cover every time zone. */
const LOOK_BACK_MS = 8 * 24 * 60 * 60_000;

/** A member's last seven days, loaded again when `changeKey` differs. Undefined until loaded. */
export function useWeek(groupId: string, userId: string, timeZone: string, changeKey: string, now: number) {
  const load = useCallback(
    () => fetchHistory(groupId, userId, Date.now(), LOOK_BACK_MS),
    [groupId, userId],
  );
  const { data, reload } = useLoad(load);

  useFocusEffect(
    useCallback(() => {
      reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a new `changeKey` reloads
    }, [reload, changeKey]),
  );

  return useMemo(() => data && weekOf(data, timeZone, now), [data, timeZone, now]);
}
