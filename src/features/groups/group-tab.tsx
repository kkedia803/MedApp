import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';

import type { Group } from './groups-api';
import { useGroups } from './groups-provider';

type Props = {
  title: string;
  /** What to say when the user has no group. */
  empty: string;
  children: (group: Group) => ReactNode;
};

/** A tab that shows the active group: its name, or why there is none to show. */
export function GroupTab({ title, empty, children }: Props) {
  const { groups, activeGroup, failed, reload } = useGroups();

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return (
    <Screen edges={['top', 'left', 'right']}>
      <Title>{title}</Title>
      {activeGroup ? (
        <>
          <Message tone="muted">{activeGroup.name}</Message>
          {children(activeGroup)}
        </>
      ) : failed ? (
        <>
          <Message tone="error">{"Couldn't load your group."}</Message>
          <Button label="Try again" onPress={reload} />
        </>
      ) : !groups ? (
        <Message>Loading your groups…</Message>
      ) : (
        <>
          <Message>{empty}</Message>
          <Button label="Go to Group" onPress={() => router.navigate('/group')} />
        </>
      )}
    </Screen>
  );
}
