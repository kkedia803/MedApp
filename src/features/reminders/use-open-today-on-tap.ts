import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { readTap } from './response';

/**
 * Opens Today when a reminder itself is tapped, including the tap that started
 * the app. Its buttons are handled in the background (`background.ts`). `ready`
 * means the signed-in screens are showing.
 */
export function useOpenTodayOnTap(ready: boolean): void {
  // Not the imported `router`, which throws if the tap started the app.
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;

    function open(response: Notifications.NotificationResponse | null) {
      if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      if (!readTap(response)) return;
      // Android keeps the last tap; without this it would open Today again.
      Notifications.clearLastNotificationResponse();
      router.dismissTo('/today');
    }

    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [ready, router]);
}
