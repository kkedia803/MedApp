import type { Look } from './look';
import type { Medicine, MedicineInput } from './medicines-api';
import { formatQuantity } from './stock';

/** One row of the schedule picker. `key` tells rows apart while editing. */
export type TimeValues = {
  key: string;
  id: string | null;
  time: string | null;
  everyDay: boolean;
  days: number[];
};

export type MedicineValues = Look & {
  forUserId: string;
  name: string;
  doseText: string;
  notes: string;
  startDate: string;
  endDate: string | null;
  /** As typed; empty means not counted. */
  quantity: string;
  expiryDate: string | null;
  times: TimeValues[];
};

export type MedicineErrors = {
  name?: string;
  doseText?: string;
  endDate?: string;
  quantity?: string;
  /** By the row's key. */
  times?: Record<string, { time?: string; days?: string }>;
};

// Keys only need to differ from one another while the app is running.
let rows = 0;

export function emptyTime(): TimeValues {
  return { key: `new-${++rows}`, id: null, time: null, everyDay: true, days: [] };
}

export function newValues(forUserId: string, startDate: string): MedicineValues {
  return {
    forUserId,
    name: '',
    doseText: '',
    notes: '',
    startDate,
    endDate: null,
    quantity: '',
    expiryDate: null,
    times: [emptyTime()],
  };
}

export function storedValues(medicine: Medicine): MedicineValues {
  const times = medicine.schedules.map((schedule) => ({
    key: schedule.id,
    id: schedule.id,
    time: schedule.time,
    everyDay: schedule.days.length === 0,
    days: schedule.days,
  }));
  return {
    forUserId: medicine.forUserId,
    name: medicine.name,
    doseText: medicine.doseText,
    notes: medicine.notes ?? '',
    ...(medicine.shape && { shape: medicine.shape }),
    ...(medicine.colour && { colour: medicine.colour }),
    ...(medicine.food && { food: medicine.food }),
    startDate: medicine.startDate,
    endDate: medicine.endDate,
    quantity: medicine.quantity === null ? '' : formatQuantity(medicine.quantity),
    expiryDate: medicine.expiryDate,
    times: times.length > 0 ? times : [emptyTime()],
  };
}

export function validateMedicine(
  values: MedicineValues,
): { input: MedicineInput; errors?: never } | { input?: never; errors: MedicineErrors } {
  const errors: MedicineErrors = {};
  const name = values.name.trim();
  const doseText = values.doseText.trim();

  if (!name) errors.name = 'Enter the medicine name.';
  if (!doseText) errors.doseText = 'Enter the dose, for example 1 tablet.';
  if (values.endDate && values.endDate < values.startDate) {
    errors.endDate = 'Choose an end date on or after the start date.';
  }

  // "30", "2.5" or "2,5": a count of up to 99999 with at most two decimals.
  let quantity: number | null = null;
  const typed = values.quantity.trim().replace(',', '.');
  if (typed) {
    if (/^\d{1,5}(\.\d{1,2})?$/.test(typed) && Number(typed) <= 99999) quantity = Number(typed);
    else errors.quantity = 'Enter a number such as 30 or 2.5.';
  }

  const seen = new Set<string>();
  const schedules: MedicineInput['schedules'] = [];
  for (const row of values.times) {
    const days = row.everyDay ? [] : [...row.days].sort((a, b) => a - b);
    const problem: { time?: string; days?: string } = {};
    if (!row.time) {
      problem.time =
        values.times.length === 1
          ? 'Choose at least one time.'
          : 'Choose a time, or remove this one.';
    } else if (seen.has(`${row.time} ${days}`)) {
      problem.time = 'This time is already listed.';
    }
    if (!row.everyDay && days.length === 0) problem.days = 'Choose at least one day.';

    if (problem.time || problem.days) errors.times = { ...errors.times, [row.key]: problem };
    else {
      seen.add(`${row.time} ${days}`);
      schedules.push({ id: row.id, time: row.time!, days });
    }
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    input: {
      name,
      doseText,
      notes: values.notes.trim(),
      startDate: values.startDate,
      endDate: values.endDate,
      quantity,
      expiryDate: values.expiryDate,
      schedules,
      ...(values.shape && { shape: values.shape }),
      ...(values.colour && { colour: values.colour }),
      ...(values.food && { food: values.food }),
    },
  };
}
