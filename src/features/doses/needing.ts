// How many other people in the group have missed a dose today: the count on the Family
// tab. The screens that read the whole group's doses keep it up to date.

import { useSyncExternalStore } from 'react';

import type { Member } from '@/features/groups/groups-api';

import { dosesToday } from './dose-rules';
import type { Dose } from './doses-api';

export function needingHelp(members: Member[], doses: Dose[], viewerId: string, now: number) {
  return members.filter(
    (member) =>
      member.userId !== viewerId &&
      dosesToday(doses, member.userId, member.timezone, now).some((dose) => dose.status === 'missed'),
  );
}

let latest: { groupId: string; count: number } = { groupId: '', count: 0 };
const listeners = new Set<() => void>();

export function setNeedingCount(groupId: string, count: number) {
  if (latest.groupId === groupId && latest.count === count) return;
  latest = { groupId, count };
  for (const listener of listeners) listener();
}

export function useNeedingCount(groupId: string | undefined): number {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => latest,
  );
  return value.groupId === groupId ? value.count : 0;
}
