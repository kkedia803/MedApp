import { fetchProfile } from '@/features/profile/profile-api';
import { withTimeout } from '@/features/reminders/dose-api';
import { supabase } from '@/lib/supabase';

/**
 * Deletes the signed-in account and its data. Safe to repeat, for when the reply
 * to a first try was lost.
 */
export async function deleteAccount(): Promise<void> {
  const { error } = await withTimeout((signal) => supabase.rpc('delete_account').abortSignal(signal));
  if (error) throw error;
}

/** For after a failed delete: throws when that cannot be told. */
export async function accountExists(userId: string): Promise<boolean> {
  return (await fetchProfile(userId)) !== null;
}
