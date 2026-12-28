import { useEffect } from 'react';

import { asNeededToday } from '@/features/doses/as-needed';
import { useAnnounceDoses } from '@/features/doses/dose-actions';
import { dosesToday, UNDO_MS } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { needingHelp, setNeedingCount } from '@/features/doses/needing';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { useRecorder } from '@/features/doses/use-recorder';
import type { Group, Member } from '@/features/groups/groups-api';
import { useGroupMedicines } from '@/features/medicines/use-group-medicines';
import { useMedicinePhotos } from '@/features/medicines/use-medicine-photos';
import { useReloadOn } from '@/features/medicines/use-reload-on';

import { heroFor, undoableByViewer } from './hero-state';

export type Viewer = { id: string; name: string; timezone: string };

const NONE: Dose[] = [];
const NOBODY: Member[] = [];

/** Everything a screen about one person's day needs. */
export function usePersonDay(group: Group, viewer: Viewer, memberId: string, focused: boolean) {
  const doses = useDoses(group.id, viewer.id);
  const { data, queued, refresh, refreshQueue } = doses;
  const {
    data: loaded,
    failed: medicinesFailed,
    reload: reloadMedicines,
  } = useGroupMedicines(group.id);
  // The doses reload on resume and on live changes: the medicines go with them.
  useReloadOn(data?.loadedAt, reloadMedicines);
  const now = useNow();
  const recorder = useRecorder({ viewerId: viewer.id, refresh, refreshQueue });

  const isMe = memberId === viewer.id;
  // Your own day does not wait to be listed among the members.
  const member =
    data?.members.find((each) => each.userId === memberId) ??
    (data && isMe
      ? { userId: viewer.id, name: viewer.name, timezone: viewer.timezone, isAdmin: false }
      : undefined);
  const today =
    data && member
      ? dosesToday(recorder.apply(data.doses), memberId, member.timezone, now)
      : [];
  const medicines = (loaded?.medicines ?? []).filter((each) => each.forUserId === memberId);
  const asNeeded = member ? asNeededToday(medicines, member, now) : [];
  const hero = heroFor(today, queued, asNeeded, loaded !== undefined && !medicinesFailed, !isMe);
  const photos = useMedicinePhotos(medicines);

  useAnnounceDoses(data?.doses ?? NONE, data?.members ?? NOBODY, viewer.id, focused);
  const needing = data ? needingHelp(data.members, data.doses, viewer.id, now).length : undefined;
  useEffect(() => {
    if (needing !== undefined) setNeedingCount(group.id, needing);
  }, [group.id, needing]);

  return {
    ...doses,
    now,
    member,
    today,
    hero,
    photos,
    medicinesFailed,
    reloadMedicines,
    recorder,
    undoable: undoableByViewer(today, viewer.id, now, UNDO_MS),
    /** What every part that acts on a dose is given. */
    shared: member &&
      data && {
        owner: member,
        members: data.members,
        viewerId: viewer.id,
        now,
        onChanged: refresh,
        onQueueChanged: refreshQueue,
      },
  };
}

export type PersonDayData = ReturnType<typeof usePersonDay>;
