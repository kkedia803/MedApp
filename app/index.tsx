import { Redirect } from 'expo-router';

import { useStrings } from '@/i18n';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useGroups } from '@/features/groups/groups-provider';

/** No content of its own: Today with a group, otherwise the Group tab. */
export default function Index() {
  const t = useStrings();
  const { groups, activeGroup, failed } = useGroups();

  if (!groups && !failed) {
    return (
      <Screen centered>
        <Message>{t.common.loadingGroups}</Message>
      </Screen>
    );
  }
  return <Redirect href={activeGroup ? '/today' : '/group'} />;
}
