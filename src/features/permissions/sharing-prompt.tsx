import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { useStrings } from '@/i18n';

import { type Circle, personIn } from './circle';

export const promptKey = (userId: string) => `medapp.sharingPrompt.${userId}`;

/**
 * Asked once of someone in several groups who has not said which of them see their
 * medicines. "Later" keeps it away until there is another group to ask about.
 */
export function SharingPrompt({ circle }: { circle: Circle }) {
  const t = useStrings();
  const { viewerId } = circle;
  const memberships = personIn(circle, viewerId)?.memberships ?? [];
  const unasked = memberships.filter((each) => each.shares === null).map((each) => each.groupId);
  const [later, setLater] = useState<string[]>();

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(promptKey(viewerId))
      .then((stored) => (stored ? (JSON.parse(stored) as string[]) : []))
      .catch(() => [])
      .then((stored) => {
        if (active) setLater(stored);
      });
    return () => {
      active = false;
    };
  }, [viewerId]);

  if (!later || memberships.length < 2 || unasked.every((id) => later.includes(id))) return null;

  function dismiss() {
    setLater(unasked);
    AsyncStorage.setItem(promptKey(viewerId), JSON.stringify(unasked)).catch(() => {});
  }

  return (
    <Card>
      <Message>{t.family.sharingPrompt}</Message>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label={t.groups.choose} compact grow onPress={() => router.push('/groups')} />
        <Button label={t.family.later} variant="link" compact onPress={dismiss} />
      </View>
    </Card>
  );
}
