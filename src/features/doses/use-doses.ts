import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useLoad } from '@/features/medicines/use-load';
import { idsIn, loadCircle, type Scope, type Viewer } from '@/features/permissions/circle';
import type { MarkStatus } from '@/features/reminders/dose-api';
import { onDosesChanged } from '@/features/reminders/events';
import { queuedFor } from '@/features/reminders/store';

import { fetchDoses } from './doses-api';
import { watchDoses } from './live-doses';

/**
 * The recent doses of the people a scope covers, the circle they belong to, and the
 * viewer's marks still waiting to be sent. While the screen is in front it reloads as their
 * doses change; also when the screen or app comes to the front, and when a queued mark is
 * settled. The component must be keyed by the scope.
 */
export function useDoses(viewer: Viewer, { userId, groupId }: Scope) {
  const { id: viewerId, name, timezone } = viewer;
  const load = useCallback(async () => {
    const circle = await loadCircle({ id: viewerId, name, timezone });
    const ids = idsIn(circle, { userId, groupId });
    const doses = await fetchDoses(ids, Date.now());
    return { circle, members: circle.people, ids, doses, loadedAt: Date.now() };
  }, [viewerId, name, timezone, userId, groupId]);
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

  // Who to listen for. A group's members are only known once loaded.
  const people = data?.ids.join() ?? (groupId ? '' : (userId ?? ''));
  useFocusEffect(
    useCallback(
      () => watchDoses(people ? people.split(',') : [], refresh, setLive),
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a new `connection` resubscribes
      [people, refresh, connection],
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
