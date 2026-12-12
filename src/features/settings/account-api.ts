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
