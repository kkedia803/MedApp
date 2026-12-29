import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import { fetchDoseOwner } from '@/features/doses/doses-api';
import { useGroups } from '@/features/groups/groups-provider';
import { type Alert, isStockAlert, readAlert, stockAlertGroup } from '@/features/push/alert';

import { readTap } from './response';

/**
 * Opens Today when a reminder itself, a missed-dose alert or a nudge is tapped,
 * including the tap that started the app. A reminder's buttons are handled in the background
 * (`background.ts`). A missed-dose alert about someone else opens their day, over Family. A
 * low-stock or expiry alert opens Medicines instead. `ready` means the signed-in screens are
 * showing.
 */
export function useOpenTodayOnTap(ready: boolean): void {
  // Not the imported `router`, which throws if the tap started the app.
  const router = useRouter();
  const { select } = useGroups();
  const { profile } = useAuth();
  const userId = profile?.id;

  useEffect(() => {
    if (!ready) return;
    let listening = true;

    /** Whose day a missed-dose alert opens: found from the dose, not from a group. */
    async function openMissed({ doseId }: Alert) {
      const owner = doseId ? await fetchDoseOwner(doseId).catch(() => null) : null;
      if (!listening) return;
      if (owner === userId) return router.dismissTo('/today');
      router.dismissTo('/group');
      // Gone, or not to be seen: Family is as far as it goes.
      if (owner) router.push({ pathname: '/member/[memberId]', params: { memberId: owner } });
    }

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
      if (alert?.kind === 'missed') openMissed(alert);
      else router.dismissTo(stock ? '/medicines' : '/today');
    }

    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      listening = false;
      subscription.remove();
    };
  }, [ready, router, select, userId]);
}
