import { supabase } from '@/lib/supabase';

import type { ReminderDose } from './types';

// Every call gives up after a while: a tap must not wait on a stalled network.
const TIMEOUT_MS = 10_000;
const LOOK_BACK_MS = 24 * 60 * 60_000;
const ROWS = 300;

export async function withTimeout<T>(run: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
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

export type MarkStatus = 'taken' | 'skipped';

/** What the database holds for a dose after a change. */
export type DoseRecord = {
  status: MarkStatus | 'pending' | 'missed';
  actedBy: string | null;
  /** Epoch ms. */
  actedAt: number | null;
  revision: number;
};

/**
 * What the server refused for good. `retry` covers everything that may work
 * later: no network, a server error, an expired token.
 */
export type Refusal = 'changed' | 'gone' | 'too-early' | 'view-only';
export type StatusReply =
  | { result: 'recorded'; record: DoseRecord }
  | { result: Refusal }
  | { result: 'retry' };

const REFUSALS: Record<string, Refusal> = {
  PT409: 'changed',
  PT404: 'gone',
  PT422: 'too-early',
  '22023': 'gone',
  '22P02': 'gone',
};

/**
 * Records, or with `pending` undoes. `revision` is the one the person was looking
 * at. Safe to repeat: asking for the status a dose already has keeps that record.
 * `actedAt` is when a mark sent late was made; the server limits how far back.
 */
export async function setDoseStatus(
  doseId: string,
  status: MarkStatus | 'pending',
  revision: number,
  actedAt?: number,
): Promise<StatusReply> {
  try {
    const { data, error } = await withTimeout((signal) =>
      supabase
        .rpc('set_dose_status', {
          p_dose_id: doseId,
          p_status: status,
          p_revision: revision,
          p_acted_at: actedAt === undefined ? undefined : new Date(actedAt).toISOString(),
        })
        .abortSignal(signal),
    );
    if (error) {
      // The server sends it as PT409, which older apps already treat as final.
      if (error.details === 'view-only') return { result: 'view-only' };
      return { result: REFUSALS[error.code] ?? 'retry' };
    }
    return {
      result: 'recorded',
      record: {
        status: data.status as DoseRecord['status'],
        actedBy: data.acted_by,
        actedAt: data.acted_at ? Date.parse(data.acted_at) : null,
        revision: data.revision,
      },
    };
  } catch {
    return { result: 'retry' };
  }
}
