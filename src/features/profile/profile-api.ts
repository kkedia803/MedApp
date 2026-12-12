import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

type Row = Database['public']['Tables']['profiles']['Row'];

export type Profile = Pick<Row, 'id' | 'display_name' | 'phone' | 'timezone'>;
export type ProfileInput = Omit<Profile, 'id'>;

const COLUMNS = 'id, display_name, phone, timezone';

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Upsert, so that retrying after a lost response does not fail as a duplicate. */
export async function saveProfile(userId: string, input: ProfileInput): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: userId, ...input })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return data;
}
