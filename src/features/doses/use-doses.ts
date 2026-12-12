import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchMembers } from '@/features/groups/groups-api';
import { useLoad } from '@/features/medicines/use-load';
import type { MarkStatus } from '@/features/reminders/dose-api';
import { onDosesChanged } from '@/features/reminders/events';
import { queuedFor } from '@/features/reminders/store';

import { fetchDoses } from './doses-api';
import { watchGroupDoses } from './live-doses';

/**
 * A group's members and recent doses (one member's with `userId`), and the
 * viewer's marks still waiting to be sent. While the screen is in front it
 * reloads as the group's doses change; also when the screen or app comes to the
 * front, and when a queued mark is settled. The component must be keyed by the
 * group and member.
 */
export function useDoses(groupId: string, viewerId: string, userId?: string) {
  const load = useCallback(async () => {
    const [members, doses] = await Promise.all([
      fetchMembers(groupId),
      fetchDoses(groupId, Date.now(), userId),
    ]);
    return { members, doses, loadedAt: Date.now() };
  }, [groupId, userId]);
  const { data, failed, reload } = useLoad(load);
  const [queued, setQueued] = useState<ReadonlyMap<string, MarkStatus>>(new Map());
  const [live, setLive] = useState(true);
  const [connection, setConnection] = useState(0);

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

  useFocusEffect(
    useCallback(
      () => watchGroupDoses(groupId, refresh, setLive),
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a new `connection` resubscribes
      [groupId, refresh, connection],
    ),
  );

  /** Subscribes afresh and reloads. */
  const reconnect = useCallback(() => {
    setConnection((previous) => previous + 1);
    return refresh();
  }, [refresh]);

  /** The rows may be out of date. */
  const paused = data !== undefined && (failed || !live);

  return { data, failed, paused, queued, refresh, refreshQueue, reconnect };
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
