import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useGroups } from '@/features/groups/groups-provider';
import { isStockAlert, readAlert, stockAlertGroup } from '@/features/push/alert';

import { readTap } from './response';

/**
 * Opens Today when a reminder itself, a missed-dose alert or a nudge is tapped,
 * including the tap that started the app. A reminder's buttons are handled in the background
 * (`background.ts`). An alert also switches to its group. A low-stock or expiry alert
 * opens Medicines instead. `ready` means the signed-in screens are showing.
 */
export function useOpenTodayOnTap(ready: boolean): void {
  // Not the imported `router`, which throws if the tap started the app.
  const router = useRouter();
  const { select } = useGroups();

  useEffect(() => {
    if (!ready) return;

    function open(response: Notifications.NotificationResponse | null) {
      if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const alert = readAlert(response);
      const stock = isStockAlert(response);
      if (!alert && !stock && !readTap(response)) return;
      // Android keeps the last tap; without this it would open Today again.
      Notifications.clearLastNotificationResponse();
      // Shows nothing of a group the person is not in.
      const group = alert?.groupId ?? stockAlertGroup(response);
      if (group) select(group);
      // Medicines is a panel over Me, so Me is reached first: `dismissTo` would put a
      // screen that is not open yet in place of the current one.
      router.dismissTo('/today');
      if (stock) router.push('/medicines');
    }

    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [ready, router, select]);
}
