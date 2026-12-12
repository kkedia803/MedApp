import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { Choice } from '@/components/choice';
import { Message } from '@/components/message';

import { setReminders } from './engine';
import { requestReminderSync } from './events';
import { areRemindersOff } from './store';

/** Reminders on or off for this person on this phone. Turning them on opens setup. */
export function ReminderToggle({ userId }: { userId: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  /** The choice that could not be saved. */
  const [failed, setFailed] = useState<boolean | null>(null);

  const load = useCallback(
    () =>
      areRemindersOff(userId).then(
        (off) => setOn(!off),
        () => setOn(true),
      ),
    [userId],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function change(next: boolean) {
    setSaving(true);
    setFailed(null);
    try {
      await setReminders(userId, next);
      setOn(next);
      requestReminderSync();
      if (next) router.push('/reminders/setup');
    } catch {
      setFailed(next);
      await load();
    }
    setSaving(false);
  }

  if (on === null) return <Message tone="muted">Loading settings…</Message>;

  return (
    <>
      <Choice
        role="checkbox"
        label="Reminders on this phone"
        checked={on}
        disabled={saving}
        onPress={() => change(!on)}
      />
      {saving && <Message tone="muted">Saving…</Message>}
      {failed !== null && (
        <>
          <Message tone="error">{"Couldn't save this setting."}</Message>
          <Button label="Try again" variant="secondary" onPress={() => change(failed)} />
        </>
      )}
    </>
  );
}
