import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchMembers } from '@/features/groups/groups-api';
import { useLoad } from '@/features/medicines/use-load';
import type { MarkStatus } from '@/features/reminders/dose-api';
import { onDosesChanged } from '@/features/reminders/events';
import { queuedFor } from '@/features/reminders/store';

import { fetchDoses } from './doses-api';

/**
 * A group's members and recent doses (one member's with `userId`), and the
 * viewer's marks still waiting to be sent. Reloads when the screen or app comes
 * to the front, and when a queued mark is settled. The component must be keyed
 * by the group and member.
 */
export function useDoses(groupId: string, viewerId: string, userId?: string) {
  const load = useCallback(async () => {
    const [members, doses] = await Promise.all([
      fetchMembers(groupId),
      fetchDoses(groupId, Date.now(), userId),
    ]);
    return { members, doses };
  }, [groupId, userId]);
  const { data, failed, reload } = useLoad(load);
  const [queued, setQueued] = useState<ReadonlyMap<string, MarkStatus>>(new Map());

  const refreshQueue = useCallback(async () => {
    // On failure the rows keep what they last knew.
    await queuedFor(viewerId).then(setQueued, () => {});
  }, [viewerId]);

  // The queue is read last, so that a mark just sent is not shown as unrecorded.
  const refresh = useCallback(async () => {
    await reload();
    await refreshQueue();
  }, [reload, refreshQueue]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      const stopListening = onDosesChanged(() => {
        refresh();
      });
      return () => {
        appState.remove();
        stopListening();
      };
    }, [refresh]),
  );

  return { data, failed, queued, refresh, refreshQueue };
}

/** The time, updated often enough to open and close the undo and early limits. */
export function useNow(everyMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);

  return now;
}
