import { type Look, lookOf } from '@/features/medicines/look';
import { type DoseRecord, withTimeout } from '@/features/reminders/dose-api';
import { supabase } from '@/lib/supabase';

export type Dose = DoseRecord &
  Look & {
  medicineId?: string;
  id: string;
  userId: string;
  /** Epoch ms. */
  scheduledAt: number;
  medicine: string;
  doseText: string;
};

/** Wide enough to hold "today", and the next midnight, in every time zone. */
const WINDOW_MS = 48 * 60 * 60_000;

/** A group's doses around `now`; one member's when `userId` is given. */
export async function fetchDoses(groupId: string, now: number, userId?: string): Promise<Dose[]> {
  const { data, error } = await withTimeout((signal) => {
    const query = supabase
      .from('doses')
      .select(
        'id, for_user_id, medicine_id, scheduled_at, status, revision, acted_by, acted_at, medicines(name, dose_text, shape, colour, food)',
      )
      .eq('group_id', groupId)
      .gte('scheduled_at', new Date(now - WINDOW_MS).toISOString())
      .lte('scheduled_at', new Date(now + WINDOW_MS).toISOString());
    return (userId ? query.eq('for_user_id', userId) : query)
      .order('scheduled_at')
      .abortSignal(signal);
  });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    userId: row.for_user_id,
    scheduledAt: Date.parse(row.scheduled_at),
    status: row.status as Dose['status'],
    revision: row.revision,
    actedBy: row.acted_by,
    actedAt: row.acted_at ? Date.parse(row.acted_at) : null,
    medicine: row.medicines.name,
    doseText: row.medicines.dose_text,
    ...(row.medicine_id && { medicineId: row.medicine_id }),
    ...lookOf(row.medicines),
  }));
}
