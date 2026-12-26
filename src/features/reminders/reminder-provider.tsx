import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useLanguage } from '@/i18n';
import { useAuth } from '@/features/auth/auth-provider';
import { useGroups } from '@/features/groups/groups-provider';
import { usePushRegistration } from '@/features/push/push-token';
import { forgetDeletedAccount } from '@/features/settings/forget-account';

import { registerReminderTasks } from './background';
import { clearReminders, syncReminders } from './engine';
import { onReminderSyncRequested } from './events';

type Reminders = {
  /** The signed-in user has a dose still to come. */
  upcoming: boolean;
};

const RemindersContext = createContext<Reminders>({ upcoming: false });

export const useReminders = () => useContext(RemindersContext);

const ignore = () => {};

/**
 * Keeps this phone's reminders current: on opening or returning to the app,
 * when asked to, and when the groups or time zone change. Cancels them on sign out.
 */
export function ReminderProvider({ children }: { children: ReactNode }) {
  const { status, profile } = useAuth();
  const { groups } = useGroups();
  const userId = status === 'ready' ? profile?.id : undefined;
  // Leaving a group or moving time zone replaces doses.
  const changes = `${profile?.timezone}|${groups?.map((group) => group.id).join()}`;
  // Waiting reminders carry their words, so a change of language writes them again.
  const words = useLanguage();
  const [upcoming, setUpcoming] = useState<{ userId: string; value: boolean } | null>(null);

  // Group alerts and silent resyncs reach the phone through this.
  usePushRegistration(userId);

  useEffect(() => {
    if (status !== 'signed-out') return;
    clearReminders().catch(ignore);
    forgetDeletedAccount().catch(ignore);
  }, [status]);

  useEffect(() => {
    if (userId) registerReminderTasks().catch(ignore);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const sync = () => {
      syncReminders().then((result) => {
        if (active && result) setUpcoming({ userId, value: result.upcoming });
      }, ignore);
    };
    sync();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    const stopListening = onReminderSyncRequested(sync);
    return () => {
      active = false;
      appState.remove();
      stopListening();
    };
  }, [userId, changes, words]);

  return (
    <RemindersContext.Provider
      value={{ upcoming: upcoming !== null && upcoming.userId === userId && upcoming.value }}>
      {children}
    </RemindersContext.Provider>
  );
}
