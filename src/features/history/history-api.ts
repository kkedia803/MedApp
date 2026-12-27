import type { Dose } from '@/features/doses/doses-api';
import { withTimeout } from '@/features/reminders/dose-api';
import { supabase } from '@/lib/supabase';

export type HistoryDose = Pick<Dose, 'id' | 'scheduledAt' | 'status' | 'medicine' | 'doseText' | 'asNeeded'>;

/** How far back streaks are counted. */
const LOOK_BACK_MS = 365 * 24 * 60 * 60_000;
/** Reaches the end of today in every time zone. */
const LOOK_AHEAD_MS = 48 * 60 * 60_000;
/** The API returns at most this many rows at once (`max_rows` in config.jsonc). */
export const PAGE = 1000;

/** One member's doses in a group over the past year, newest first. */
export async function fetchHistory(
  groupId: string,
  userId: string,
  now: number,
  lookBackMs = LOOK_BACK_MS,
): Promise<HistoryDose[]> {
  const doses: HistoryDose[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await withTimeout((signal) =>
      supabase
        .from('doses')
        .select('id, scheduled_at, status, as_needed, medicines(name, dose_text)')
        .eq('group_id', groupId)
        .eq('for_user_id', userId)
        .gte('scheduled_at', new Date(now - lookBackMs).toISOString())
        .lte('scheduled_at', new Date(now + LOOK_AHEAD_MS).toISOString())
        .order('scheduled_at', { ascending: false })
        // Two medicines can share a time: pages must not overlap.
        .order('id')
        .range(from, from + PAGE - 1)
        .abortSignal(signal),
    );
    if (error) throw error;
    doses.push(
      ...data.map((row) => ({
        id: row.id,
        scheduledAt: Date.parse(row.scheduled_at),
        status: row.status as Dose['status'],
        medicine: row.medicines.name,
        doseText: row.medicines.dose_text,
        ...(row.as_needed && { asNeeded: true }),
      })),
    );
    if (data.length < PAGE) return doses;
  }
}
