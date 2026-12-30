import { withTimeout } from '@/features/reminders/dose-api';
import { supabase } from '@/lib/supabase';

import { type Look, lookOf } from './look';
import type { RepeatKind } from './repeat';

/** `time` is "HH:MM" in the owner's time zone. `days`: 1 = Monday; empty = every day. */
export type Schedule = { id: string; time: string; days: number[] };

export type Medicine = Look & {
  id: string;
  /** The home group, kept for older apps; null when it has none. */
  groupId: string | null;
  forUserId: string;
  /** Null once that account is deleted. */
  addedBy: string | null;
  name: string;
  doseText: string;
  notes: string | null;
  /** Dates are "YYYY-MM-DD" in the owner's time zone. */
  startDate: string;
  endDate: string | null;
  active: boolean;
  /** "YYYY-MM-DD", or null when none was entered. */
  expiryDate: string | null;
  /** What is left, in whatever the dose counts; null when not counted. */
  quantity: number | null;
  /** The photo's name in storage. Shown through the medicine-photo function. */
  photoKey: string | null;
  /** Left out means weekly: times on chosen days of the week. */
  repeatKind?: RepeatKind;
  /** Days between doses, for `interval`. */
  repeatEvery?: number | null;
  /** The local date of each scheduled dose lately taken or skipped, once per dose. */
  recorded?: string[];
  /** The times of any kind; `days` is empty unless weekly, and there are none when needed. */
  schedules: Schedule[];
};

export type MedicineInput = Look & {
  name: string;
  doseText: string;
  notes: string;
  startDate: string;
  endDate: string | null;
  /** Saved by setMedicineStock, not by add or update. */
  quantity: number | null;
  expiryDate: string | null;
  repeatKind: RepeatKind;
  repeatEvery: number | null;
  /** `id` is null for a time that was just added. */
  schedules: { id: string | null; time: string; days: number[] }[];
};

const COLUMNS =
  'id, group_id, for_user_id, added_by, name, dose_text, notes, start_date, end_date, active, shape, colour, food, expiry_date, quantity, photo_key, repeat_kind, repeat_every, schedules(id, time_of_day, days_of_week), repeat_times(id, time_of_day), doses(local_date, as_needed)';

/** Today, wherever the owner is, lies within this. */
const RECORDED_MS = 48 * 60 * 60_000;
const recordedSince = () => new Date(Date.now() - RECORDED_MS).toISOString();
const RECORDED = ['taken', 'skipped'];

type Row = {
  id: string;
  group_id: string | null;
  for_user_id: string;
  added_by: string | null;
  name: string;
  dose_text: string;
  notes: string | null;
  start_date: string;
  end_date: string | null;
  active: boolean;
  shape?: string | null;
  colour?: string | null;
  food?: string | null;
  expiry_date: string | null;
  quantity: number | string | null;
  photo_key: string | null;
  repeat_kind?: string;
  repeat_every?: number | null;
  schedules: { id: string; time_of_day: string; days_of_week: number[] }[];
  repeat_times?: { id: string; time_of_day: string }[];
  doses?: { local_date: string | null; as_needed: boolean }[];
};

function toMedicine(row: Row): Medicine {
  return {
    id: row.id,
    groupId: row.group_id,
    forUserId: row.for_user_id,
    addedBy: row.added_by,
    name: row.name,
    doseText: row.dose_text,
    notes: row.notes,
    startDate: row.start_date,
    endDate: row.end_date,
    active: row.active,
    expiryDate: row.expiry_date,
    quantity: row.quantity === null ? null : Number(row.quantity),
    photoKey: row.photo_key,
    ...lookOf(row),
    repeatKind: (row.repeat_kind ?? 'weekly') as RepeatKind,
    repeatEvery: row.repeat_every ?? null,
    recorded: (row.doses ?? []).flatMap((dose) =>
      dose.local_date && !dose.as_needed ? [dose.local_date] : [],
    ),
    schedules: [
      ...row.schedules,
      ...(row.repeat_times ?? []).map((time) => ({ ...time, days_of_week: [] })),
    ]
      .map((schedule) => ({
        id: schedule.id,
        time: schedule.time_of_day.slice(0, 5),
        days: [...schedule.days_of_week].sort((a, b) => a - b),
      }))
      .sort((a, b) => a.time.localeCompare(b.time) || a.days.join().localeCompare(b.days.join())),
  };
}

/** These people's medicines that you are shown, stopped ones included, by name. */
export async function fetchMedicines(userIds: string[]): Promise<Medicine[]> {
  if (userIds.length === 0) return [];
  const { data, error } = await supabase
    .from('medicines')
    .select(COLUMNS)
    .in('for_user_id', userIds)
    .in('doses.status', RECORDED)
    .gte('doses.scheduled_at', recordedSince())
    .order('name');
  if (error) throw error;
  return data.map(toMedicine);
}

/** The medicines whose stock and expiry this person is told about: theirs and ones they added. */
export async function fetchAlertMedicines(userId: string): Promise<Medicine[]> {
  const { data, error } = await withTimeout((signal) =>
    supabase
      .from('medicines')
      .select(COLUMNS)
      .eq('active', true)
      .or(`for_user_id.eq.${userId},added_by.eq.${userId}`)
      .in('doses.status', RECORDED)
      .gte('doses.scheduled_at', recordedSince())
      .abortSignal(signal),
  );
  if (error) throw error;
  return data.map(toMedicine);
}

/** Null when there is no such medicine, or it is not the caller's to see. */
export async function fetchMedicine(id: string): Promise<Medicine | null> {
  const { data, error } = await supabase
    .from('medicines')
    .select(COLUMNS)
    .eq('id', id)
    .in('doses.status', RECORDED)
    .gte('doses.scheduled_at', recordedSince())
    .maybeSingle();
  if (error) {
    // 22P02: a link with something that is not an id.
    if (error.code === '22P02') return null;
    throw error;
  }
  return data && toMedicine(data);
}

/**
 * An id for a medicine about to be added. Choosing it here makes saving again after
 * a lost reply update that medicine instead of adding a second one. It only has
 * to be unique, not secret.
 */
export function newMedicineId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (slot) => {
    const random = Math.floor(Math.random() * 16);
    return (slot === 'x' ? random : (random & 3) | 8).toString(16);
  });
}

function toArgs(input: MedicineInput) {
  return {
    p_name: input.name,
    p_dose_text: input.doseText,
    p_start_date: input.startDate,
    // Always sent: without it the database takes the save to be from an older app.
    p_repeat_kind: input.repeatKind,
    ...(input.repeatEvery !== null && { p_repeat_every: input.repeatEvery }),
    p_schedules: input.schedules.map((schedule) => ({
      id: schedule.id,
      time_of_day: schedule.time,
      days_of_week: schedule.days,
    })),
    // Left out, these are stored as null.
    p_end_date: input.endDate ?? undefined,
    p_notes: input.notes || undefined,
    ...(input.shape && { p_shape: input.shape }),
    ...(input.colour && { p_colour: input.colour }),
    ...(input.food && { p_food: input.food }),
  };
}

/** Saves the medicine and its times together, or nothing. */
export async function addMedicine(
  id: string,
  forUserId: string,
  input: MedicineInput,
): Promise<void> {
  const { error } = await supabase.rpc('add_medicine', {
    p_medicine_id: id,
    // No group: the server chooses the home. (The generated type does not allow for null.)
    p_group_id: null as unknown as string,
    p_for_user_id: forUserId,
    ...toArgs(input),
  });
  if (error) throw error;
}

export async function updateMedicine(id: string, input: MedicineInput): Promise<void> {
  const { error } = await supabase.rpc('update_medicine', { p_medicine_id: id, ...toArgs(input) });
  if (error) throw error;
}

/**
 * Sets both exactly: null clears one. Call it only when one changed, so that saving an
 * edit does not overwrite a quantity that doses have taken down meanwhile.
 */
export async function setMedicineStock(
  id: string,
  quantity: number | null,
  expiryDate: string | null,
  /** Which of the two to write; the other is left as the database has it. */
  set: { quantity: boolean; expiryDate: boolean } = { quantity: true, expiryDate: true },
): Promise<void> {
  const { error } = await supabase.rpc('set_medicine_stock', {
    p_medicine_id: id,
    p_quantity: quantity as number,
    p_expiry_date: expiryDate as string,
    p_set_quantity: set.quantity,
    p_set_expiry: set.expiryDate,
  });
  if (error) throw error;
}

/** Medicines are never deleted: stopping ends future doses and keeps the past ones. */
export async function stopMedicine(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('medicines')
    .update({ active: false })
    .eq('id', id)
    .select('id');
  if (error) throw error;
  // Row level security hides a medicine rather than failing.
  if (data.length === 0) throw Object.assign(new Error('medicine not found'), { code: 'PT404' });
}
