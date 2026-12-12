import { Redirect } from 'expo-router';

import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useGroups } from '@/features/groups/groups-provider';

/** No content of its own: Today with a group, otherwise the Group tab. */
export default function Index() {
  const { groups, activeGroup, failed } = useGroups();

  if (!groups && !failed) {
    return (
      <Screen centered>
        <Message>Loading your groups…</Message>
      </Screen>
    );
  }
  return <Redirect href={activeGroup ? '/today' : '/group'} />;
}
