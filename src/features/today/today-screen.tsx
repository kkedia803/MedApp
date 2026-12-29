import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useGroups } from '@/features/groups/groups-provider';
import { useViewer } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';

import { PersonDay } from './person-day';

/** Me: your own day, in a group or not. */
export function TodayScreen() {
  const t = useStrings();
  const viewer = useViewer();
  const { groups, activeGroup, failed, reload } = useGroups();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  // Gone for a moment while signing out.
  if (!viewer) return null;

  // Wait for the first answer about groups, not for a group: right after sign in this tab is
  // mounted before it counts as in front, and what loads on focus would then never load.
  if (!groups && !failed) {
    return (
      <Screen centered>
        <Message>{t.today.loading}</Message>
      </Screen>
    );
  }

  // Not keyed by the group: it only changes whose missed doses are counted, and your day stays.
  return <PersonDay key={viewer.id} viewer={viewer} badgeGroup={activeGroup?.id} />;
}
