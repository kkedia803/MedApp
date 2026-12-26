import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';

import type { Group } from './groups-api';
import { useGroups } from './groups-provider';

type Props = {
  title: string;
  accent?: string;
  /** Replaces the title and group name. */
  header?: ReactNode;
  /** What to say when the user has no group. */
  empty: string;
  /** What to offer then, instead of the way to the Family tab. */
  noGroup?: ReactNode;
  children: (group: Group) => ReactNode;
};

/** A tab that shows the active group: its name, or why there is none to show. */
export function GroupTab({ title, accent, header, empty, noGroup, children }: Props) {
  const { groups, activeGroup, failed, reload } = useGroups();
  const t = useStrings();

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return (
    <Screen edges={['top', 'left', 'right']}>
      {header ?? <Title accent={accent}>{title}</Title>}
      {activeGroup ? (
        <>
          {!header && <Message tone="muted">{activeGroup.name}</Message>}
          {children(activeGroup)}
        </>
      ) : failed ? (
        <EmptyState
          art="warning"
          title={t.common.didNotLoad}
          accent={t.common.didNotLoadAccent}
          tone="error"
          message={t.common.loadGroupFailed}>
          <Button label={t.common.tryAgain} onPress={reload} />
        </EmptyState>
      ) : !groups ? (
        <Message tone="muted">{t.common.loadingGroups}</Message>
      ) : (
        <EmptyState art="box" title={t.family.betterTitle} accent={t.family.betterAccent} message={empty}>
          {noGroup ?? <Button label={t.family.goToFamily} onPress={() => router.navigate('/group')} />}
        </EmptyState>
      )}
    </Screen>
  );
}
