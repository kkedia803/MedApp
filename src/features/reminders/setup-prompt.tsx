import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';

import { useReminders } from './reminder-provider';
import { dismissPrompt, isPromptDismissed } from './store';

/** Offered once on this device, the first time the user has a dose to come. */
export function SetupPrompt() {
  const { upcoming } = useReminders();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (!upcoming) return;
    let active = true;
    isPromptDismissed().then(
      (value) => active && setDismissed(value),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [upcoming]);

  if (!upcoming || dismissed) return null;

  function dismiss() {
    setDismissed(true);
    // At worst it is offered again.
    dismissPrompt().catch(() => {});
  }

  return (
    <Card>
      <Message>Get reminded on this phone when your medicines are due.</Message>
      <Button
        label="Set up reminders"
        onPress={() => {
          dismiss();
          router.push('/reminders/setup');
        }}
      />
      <Button label="Later" variant="link" compact onPress={dismiss} />
    </Card>
  );
}
