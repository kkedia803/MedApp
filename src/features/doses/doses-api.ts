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
  /** Recorded when needed: never scheduled, so never due or missed. */
  asNeeded?: boolean;
};

/** Wide enough to hold "today", and the next midnight, in every time zone. */
const WINDOW_MS = 48 * 60 * 60_000;

/** A group's doses around `now`; one member's when `userId` is given. */
export async function fetchDoses(groupId: string, now: number, userId?: string): Promise<Dose[]> {
  const { data, error } = await withTimeout((signal) => {
    const query = supabase
      .from('doses')
      .select(
        'id, for_user_id, medicine_id, scheduled_at, status, revision, acted_by, acted_at, as_needed, medicines(name, dose_text, shape, colour, food)',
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
    ...(row.as_needed && { asNeeded: true }),
    ...lookOf(row.medicines),
  }));
}

/**
 * Records a dose of an as-needed medicine as taken now. `doseId` is chosen by the caller, so
 * that repeating a call whose reply was lost records it once.
 */
export async function recordAsNeeded(doseId: string, medicineId: string): Promise<void> {
  const { error } = await withTimeout((signal) =>
    supabase
      .rpc('record_as_needed_dose', { p_dose_id: doseId, p_medicine_id: medicineId })
      .abortSignal(signal),
  );
  if (error) throw error;
}
