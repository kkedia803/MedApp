import { fetchAlertMedicines } from '@/features/medicines/medicines-api';
import { fetchCare } from '@/features/permissions/permissions-api';

import * as notifications from './notifications';
import { planStockAlerts, stockIdentifier, withoutUnfired } from './stock-alerts';
import * as store from './store';

/** Brings the phone's low-stock and expiry alerts up to date. A failed load changes nothing. */
export async function syncStockAlerts(userId: string): Promise<void> {
  // Android drops what may not be shown, so nothing counts as said until it may be.
  if (!(await notifications.areAllowed())) return forgetUnfiredStockAlerts(userId);
  const [added, care] = await Promise.all([fetchAlertMedicines(userId), fetchCare(userId)]);
  // Your own, and ones you added for others whose medicines you may still edit.
  const medicines = added.filter(
    (medicine) => medicine.forUserId === userId || care.editable.includes(medicine.forUserId),
  );
  const now = Date.now();
  const plan = planStockAlerts({
    now,
    medicines,
    said: await store.readStockSaid(userId),
    scheduled: await notifications.scheduledIdentifiers(),
  });

  for (const identifier of plan.cancel) await notifications.cancel(identifier);
  for (const { identifier, fireAt } of plan.schedule) {
    await notifications.scheduleStockAlert('expiry', identifier, plan.groups[identifier], fireAt);
  }
  const today = new Date(now).toISOString().slice(0, 10);
  for (const kind of plan.show) {
    await notifications.scheduleStockAlert(
      kind,
      stockIdentifier(kind, `now-${today}`),
      plan.groups[kind],
    );
  }
  await store.writeStockSaid(userId, plan.said);
}

/** After every waiting alert was cancelled: those not yet fired are to be planned again. */
export async function forgetUnfiredStockAlerts(userId: string): Promise<void> {
  const said = await store.readStockSaid(userId);
  if (Object.keys(said).length === 0) return;
  await store.writeStockSaid(userId, withoutUnfired(said, Date.now()));
}
