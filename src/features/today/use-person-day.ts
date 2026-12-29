import { useEffect } from 'react';

import { asNeededToday } from '@/features/doses/as-needed';
import { useAnnounceDoses } from '@/features/doses/dose-actions';
import { dosesToday, UNDO_MS } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { needingHelp, setNeedingCount } from '@/features/doses/needing';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { useRecorder } from '@/features/doses/use-recorder';
import type { Member } from '@/features/groups/groups-api';
import { useMedicinePhotos } from '@/features/medicines/use-medicine-photos';
import { useMedicines } from '@/features/medicines/use-medicines';
import { useReloadOn } from '@/features/medicines/use-reload-on';
import { mayEdit, membersOf, type Viewer } from '@/features/permissions/circle';

import { heroFor, undoableByViewer } from './hero-state';

export type { Viewer };

const NONE: Dose[] = [];
const NOBODY: Member[] = [];

/**
 * Everything a screen about one person's day needs. `badgeGroup` is the Family tab's group,
 * whose missed doses are then counted for its badge.
 */
export function usePersonDay(viewer: Viewer, memberId: string, focused: boolean, badgeGroup?: string) {
  const doses = useDoses(viewer, { userId: memberId, groupId: badgeGroup });
  const { data, queued, refresh, refreshQueue } = doses;
  const {
    data: loaded,
    failed: medicinesFailed,
    reload: reloadMedicines,
  } = useMedicines(viewer, { userId: memberId });
  // The doses reload on resume and on live changes: the medicines go with them.
  useReloadOn(data?.loadedAt, reloadMedicines);
  const now = useNow();
  const recorder = useRecorder({ viewerId: viewer.id, refresh, refreshQueue });

  const isMe = memberId === viewer.id;
  const member = data?.members.find((each) => each.userId === memberId);
  const canEdit = isMe || (data ? mayEdit(data.circle, memberId) : false);
  const today =
    data && member
      ? dosesToday(recorder.apply(data.doses), memberId, member.timezone, now)
      : [];
  const medicines = (loaded?.medicines ?? []).filter((each) => each.forUserId === memberId);
  const asNeeded = member ? asNeededToday(medicines, member, now) : [];
  const hero = heroFor(today, queued, asNeeded, loaded !== undefined && !medicinesFailed, !isMe);
  const photos = useMedicinePhotos(medicines);

  useAnnounceDoses(data?.doses ?? NONE, data?.members ?? NOBODY, viewer.id, focused);
  const needing =
    data && badgeGroup
      ? needingHelp(membersOf(data.circle, badgeGroup), data.doses, viewer.id, now).length
      : undefined;
  useEffect(() => {
    if (badgeGroup && needing !== undefined) setNeedingCount(badgeGroup, needing);
  }, [badgeGroup, needing]);

  return {
    ...doses,
    now,
    member,
    canEdit,
    today,
    hero,
    photos,
    medicinesFailed,
    reloadMedicines,
    recorder,
    undoable: canEdit ? undoableByViewer(today, viewer.id, now, UNDO_MS) : undefined,
    /** What every part that acts on a dose is given. */
    shared: member &&
      data && {
        owner: member,
        members: data.members,
        viewerId: viewer.id,
        canEdit,
        now,
        onChanged: refresh,
        onQueueChanged: refreshQueue,
      },
  };
}

export type PersonDayData = ReturnType<typeof usePersonDay>;
