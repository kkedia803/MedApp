import { fetchMembers } from '@/features/groups/groups-api';
import type { Dose } from '@/features/doses/doses-api';
import { withTimeout } from '@/features/reminders/dose-api';
import { type Look, lookOf } from '@/features/medicines/look';
import { supabase } from '@/lib/supabase';

/** The server's limit on app nudges for one dose. */
export const PUSH_LIMIT_MS = 15 * 60_000;

export type Nudge = {
  id: string;
  /** Null once they have left the group. */
  from: string | null;
  channel: 'push' | 'whatsapp';
  /** Epoch ms. */
  at: number;
};

export type NudgeData = {
  dose: Look & {
    id: string;
    groupId: string;
    userId: string;
    scheduledAt: number;
    medicine: string;
    status: Dose['status'];
  };
  to: { name: string; timezone: string; phone: string | null };
  /** Newest first. */
  history: Nudge[];
};

/** Null when the dose is gone or not the viewer's to see. */
export async function fetchNudgeData(doseId: string): Promise<NudgeData | null> {
  const { data: dose, error } = await withTimeout((signal) =>
    supabase
      .from('doses')
      .select('id, group_id, for_user_id, scheduled_at, status, medicines(name, shape, colour)')
      .eq('id', doseId)
      .abortSignal(signal)
      .maybeSingle(),
  );
  if (error) throw error;
  if (!dose) return null;

  const [members, profile, nudges] = await Promise.all([
    fetchMembers(dose.group_id),
    withTimeout((signal) =>
      supabase
        .from('profiles')
        .select('phone')
        .eq('id', dose.for_user_id)
        .abortSignal(signal)
        .maybeSingle(),
    ),
    withTimeout((signal) =>
      supabase
        .from('nudges')
        .select('id, from_user_id, channel, created_at')
        .eq('dose_id', doseId)
        .order('created_at', { ascending: false })
        .limit(20)
        .abortSignal(signal),
    ),
  ]);
  if (profile.error) throw profile.error;
  if (nudges.error) throw nudges.error;
  const owner = members.find((member) => member.userId === dose.for_user_id);
  if (!owner) return null;

  return {
    dose: {
      id: dose.id,
      groupId: dose.group_id,
      userId: dose.for_user_id,
      scheduledAt: Date.parse(dose.scheduled_at),
      medicine: dose.medicines.name,
      ...lookOf(dose.medicines),
      status: dose.status as Dose['status'],
    },
    to: { name: owner.name, timezone: owner.timezone, phone: profile.data?.phone ?? null },
    history: nudges.data.map((row) => ({
      id: row.id,
      from: members.find((member) => member.userId === row.from_user_id)?.name ?? null,
      channel: row.channel as Nudge['channel'],
      at: Date.parse(row.created_at),
    })),
  };
}

export type PushResult =
  | { result: 'sent' | 'no-device' | 'closed' }
  | { result: 'limited'; nextAt: number };

export async function sendPushNudge(doseId: string): Promise<PushResult> {
  const { data, error } = await withTimeout((signal) =>
    supabase.rpc('send_nudge', { p_dose_id: doseId }).abortSignal(signal),
  );
  if (error) throw error;
  const row = data[0];
  const result = row.result as PushResult['result'];
  return result === 'limited' ? { result, nextAt: Date.parse(row.next_at) } : { result };
}

/** Records that WhatsApp was opened; whether anything was sent is not known. */
export async function recordWhatsApp(doseId: string, toUserId: string): Promise<void> {
  const { error } = await withTimeout((signal) =>
    supabase
      .from('nudges')
      .insert({ dose_id: doseId, to_user_id: toUserId, channel: 'whatsapp' })
      .abortSignal(signal),
  );
  if (error) throw error;
}
