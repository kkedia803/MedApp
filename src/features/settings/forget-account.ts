import AsyncStorage from '@react-native-async-storage/async-storage';

import { clearDeletionMarker, readDeletionMarker } from '@/features/auth/deletion-marker';
import { activeGroupKey } from '@/features/groups/groups-provider';
import { differentKey } from '@/features/medicines/duplicates';
import { promptKey } from '@/features/permissions/sharing-prompt';
import { forgetReminders } from '@/features/reminders/engine';

/** Drops what this phone keeps for a deleted account. Tries everything; never fails. */
export async function forgetAccount(userId: string): Promise<void> {
  const cleared = await forgetReminders(userId).then(
    () => true,
    () => false,
  );
  for (const key of [activeGroupKey(userId), differentKey(userId), promptKey(userId)]) {
    await AsyncStorage.removeItem(key).catch(() => {});
  }
  // The marker stays after a failure, so the next sign out tries again.
  if (cleared) await clearDeletionMarker(userId).catch(() => {});
}

/** On sign out: finishes a confirmed deletion. An unconfirmed one keeps its data. */
export async function forgetDeletedAccount(): Promise<void> {
  const marker = await readDeletionMarker().catch(() => null);
  if (marker?.confirmed) await forgetAccount(marker.userId);
}
