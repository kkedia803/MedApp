import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { Button } from '@/components/button';
import { useAuth } from '@/features/auth/auth-provider';
import { GroupTab } from '@/features/groups/group-tab';
import { useGroups } from '@/features/groups/groups-provider';
import { useStrings } from '@/i18n';

import { PersonDay } from './person-day';

/** Me: your own day, in your active group. */
export function TodayScreen() {
  const t = useStrings();
  const { profile } = useAuth();
  const { groups, activeGroup, reload } = useGroups();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  // Gone for a moment while signing out.
  if (!profile) return null;

  if (!activeGroup) {
    return (
      <GroupTab
        title={t.tabs.me}
        empty={t.today.empty}
        noGroup={
          <>
            <Button label={t.family.create} onPress={() => router.push('/group/create')} />
            <Button label={t.family.join} variant="secondary" onPress={() => router.push('/group/join')} />
          </>
        }>
        {() => null}
      </GroupTab>
    );
  }

  const viewer = { id: profile.id, name: profile.display_name, timezone: profile.timezone };
  return (
    <PersonDay
      key={activeGroup.id}
      group={activeGroup}
      viewer={viewer}
      memberId={viewer.id}
      showGroup={(groups?.length ?? 0) > 1}
    />
  );
}
