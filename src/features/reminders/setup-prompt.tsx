import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';

import { useReminders } from './reminder-provider';
import { dismissPrompt, isPromptDismissed } from './store';

/** Offered once on this device, the first time the user has a dose to come. */
export function SetupPrompt({
  instead = null,
}: {
  /** Shown in the same place while there is nothing to offer. */
  instead?: ReactNode;
}) {
  const t = useStrings();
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

  if (!upcoming || dismissed) return instead;

  function dismiss() {
    setDismissed(true);
    // At worst it is offered again.
    dismissPrompt().catch(() => {});
  }

  return (
    <Card>
      <Message>{t.reminders.prompt}</Message>
      <Button
        label={t.reminders.setUp}
        onPress={() => {
          dismiss();
          router.push('/reminders/setup');
        }}
      />
      <Button label={t.reminders.later} variant="link" compact onPress={dismiss} />
    </Card>
  );
}
