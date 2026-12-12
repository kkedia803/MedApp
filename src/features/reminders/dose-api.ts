import { supabase } from '@/lib/supabase';

import type { ReminderDose } from './types';

// Every call gives up after a while: a tap must not wait on a stalled network.
const TIMEOUT_MS = 10_000;
const LOOK_BACK_MS = 24 * 60 * 60_000;
const ROWS = 300;

async function withTimeout<T>(run: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Who is signed in. `unknown` when that cannot be told right now: offline with an
 * expired token, for example.
 */
export async function currentUser(): Promise<
  { kind: 'user'; id: string } | { kind: 'signed-out' } | { kind: 'unknown' }
> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (data.session) return { kind: 'user', id: data.session.user.id };
    return { kind: error ? 'unknown' : 'signed-out' };
  } catch {
    return { kind: 'unknown' };
  }
}

/** The user's unrecorded doses from the last day onwards, in all their groups. */
export async function fetchReminderDoses(userId: string, now: number): Promise<ReminderDose[]> {
  const { data, error } = await withTimeout((signal) =>
    supabase
      .from('doses')
      .select('id, scheduled_at, status, revision, medicines(name)')
      .eq('for_user_id', userId)
      .in('status', ['pending', 'missed'])
      .gte('scheduled_at', new Date(now - LOOK_BACK_MS).toISOString())
      .order('scheduled_at')
      .limit(ROWS)
      .abortSignal(signal),
  );
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    scheduledAt: Date.parse(row.scheduled_at),
    status: row.status as ReminderDose['status'],
    revision: row.revision,
    medicine: row.medicines.name,
  }));
}

/** `gone`: replaced, or no longer the user's to see. `unknown`: could not ask. */
export async function fetchDoseState(
  doseId: string,
): Promise<'pending' | 'recorded' | 'gone' | 'unknown'> {
  try {
    const { data, error } = await withTimeout((signal) =>
      supabase.from('doses').select('status').eq('id', doseId).abortSignal(signal).maybeSingle(),
    );
    if (error) return 'unknown';
    if (!data) return 'gone';
    return data.status === 'taken' || data.status === 'skipped' ? 'recorded' : 'pending';
  } catch {
    return 'unknown';
  }
}

/**
 * What the server refused for good. `retry` covers everything that may work
 * later: no network, a server error, an expired token.
 */
export type TakenResult = 'recorded' | 'changed' | 'gone' | 'too-early' | 'retry';

const REFUSALS: Record<string, TakenResult> = {
  PT409: 'changed',
  PT404: 'gone',
  PT422: 'too-early',
  '22023': 'gone',
  '22P02': 'gone',
};

/** Safe to repeat: recording a dose that is already taken keeps the first record. */
export async function recordTaken(doseId: string, revision: number): Promise<TakenResult> {
  try {
    const { error } = await withTimeout((signal) =>
      supabase
        .rpc('set_dose_status', { p_dose_id: doseId, p_status: 'taken', p_revision: revision })
        .abortSignal(signal),
    );
    if (!error) return 'recorded';
    return REFUSALS[error.code] ?? 'retry';
  } catch {
    return 'retry';
  }
}
