import AsyncStorage from '@react-native-async-storage/async-storage';

// Who on this phone asked to delete their account and may not have heard the
// outcome. Their data is dropped only once the deletion is confirmed.

const KEY = 'medapp.account.deleting';
/** Sign out does not wait longer than this to learn the outcome. */
export const CHECK_WAIT_MS = 5_000;

export type DeletionMarker = { userId: string; confirmed: boolean };

export async function readDeletionMarker(): Promise<DeletionMarker | null> {
  const value = await AsyncStorage.getItem(KEY);
  return value ? (JSON.parse(value) as DeletionMarker) : null;
}

const write = (marker: DeletionMarker) => AsyncStorage.setItem(KEY, JSON.stringify(marker));

/** Before asking the server. A repeat does not undo a confirmation. */
export async function markDeletion(userId: string): Promise<void> {
  const marker = await readDeletionMarker();
  if (marker?.userId !== userId || !marker.confirmed) await write({ userId, confirmed: false });
}

/** The server says the account is gone. */
export const confirmDeletion = (userId: string) => write({ userId, confirmed: true });

/** For an account that is gone and tidied up, or one that turns out to exist. */
export async function clearDeletionMarker(userId: string): Promise<void> {
  if ((await readDeletionMarker())?.userId === userId) await AsyncStorage.removeItem(KEY);
}

/**
 * Before signing out, while the session can still tell: asks whether a marked
 * account exists. No answer changes nothing. Never fails.
 */
export async function settleDeletion(
  userId: string,
  accountExists: () => Promise<boolean>,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const marker = await readDeletionMarker();
    if (marker?.userId !== userId || marker.confirmed) return;
    const exists = await Promise.race([
      accountExists(),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), CHECK_WAIT_MS);
      }),
    ]);
    if (exists === true) await clearDeletionMarker(userId);
    if (exists === false) await confirmDeletion(userId);
  } catch {
    // Unknown.
  } finally {
    clearTimeout(timer);
  }
}
