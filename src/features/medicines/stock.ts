// Quantity left and expiry, as the medicine list says them. How much one dose takes out
// is decided by the database (private.dose_amount); doseAmount here is the same rule, so
// the "days left" estimate agrees with what is actually taken out.

import { formatDate } from './date-time';
import type { Medicine } from './medicines-api';
import { addDays, daysBetween, isDueOn } from './repeat';
import { strings } from '@/i18n';

/** Strengths, not counts: "500 mg" is one 500 mg tablet. */
const STRENGTH_UNITS = new Set([
  'mg', 'mcg', 'ug', 'g', 'gm', 'gram', 'grams', 'milligram', 'milligrams', 'iu', 'meq', 'mmol', '%',
  'मिग्रा', 'मिलीग्राम', 'एमजी', 'ग्राम', 'ग्रा', 'माइक्रोग्राम', 'एमसीजी', 'आईयू',
]);

/** The number a dose text starts with ("2 tablets" is 2, "1/2 tablet" 0.5), else 1. */
export function doseAmount(doseText: string): number {
  const text = doseText.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966));
  // A unit word may hold vowel signs or dots: "मिग्रा", "मि.ग्रा.".
  const fraction = /^\s*(\d{1,4})\s*\/\s*(\d{1,4})(?!\d)\s*([^\s\d,;:()+/-]*)/.exec(text);
  const plain = /^\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d)\s*([^\s\d,;:()+/-]*)/.exec(text);
  let amount: number | undefined;
  let word = '';
  if (fraction && Number(fraction[2]) > 0) {
    amount = Number(fraction[1]) / Number(fraction[2]);
    word = fraction[3];
  } else if (plain) {
    amount = Number(plain[1]);
    word = plain[2];
  }
  const unit = word.replace(/\./g, '').toLowerCase();
  if (amount === undefined || amount <= 0 || STRENGTH_UNITS.has(unit)) return 1;
  return Math.max(Math.round(amount * 100) / 100, 0.01);
}

/** A quantity as people write it: "30", "2.5", never "30.00". */
export const formatQuantity = (quantity: number) => String(Math.round(quantity * 100) / 100);

/** What the estimates need of a medicine. */
export type StockMedicine = Pick<Medicine, 'doseText' | 'schedules'> &
  Partial<Pick<Medicine, 'repeatKind' | 'repeatEvery' | 'startDate' | 'endDate' | 'recorded'>>;

/** Low stock is said once this much is left: days, or doses of an as-needed medicine. */
export const LOW_DAYS = 7;
export const LOW_DOSES = 5;

/**
 * How many days the quantity lasts from `today`, counted in whole hundredths so that 0.3 left
 * at 0.1 three times a day is 1 day, not 0. A time of day counts once on a day, however many
 * schedules list it, as the server creates one dose for it. Null when it cannot be said:
 * no times, or taken only when needed.
 */
export function daysLeft(
  quantity: number,
  medicine: StockMedicine,
  /** Matters only for "every N days" and monthly medicines. */
  today: string = medicine.startDate ?? '',
): number | null {
  const kind = medicine.repeatKind ?? 'weekly';
  if (kind === 'as_needed') return null;
  const amount = Math.round(doseAmount(medicine.doseText) * 100);
  const have = Math.round(quantity * 100);

  if (kind === 'weekly') {
    const slots = new Set<string>();
    for (const schedule of medicine.schedules) {
      const days = schedule.days.length === 0 ? [1, 2, 3, 4, 5, 6, 7] : schedule.days;
      for (const day of days) slots.add(`${schedule.time.slice(0, 5)}|${day}`);
    }
    const perWeek = slots.size * amount;
    return perWeek === 0 ? null : Math.floor((have * 7) / perWeek);
  }

  const perDay = new Set(medicine.schedules.map((schedule) => schedule.time.slice(0, 5))).size * amount;
  if (perDay === 0) return null;
  const startDate = medicine.startDate ?? today;
  const repeat = { kind, every: medicine.repeatEvery ?? 1, startDate };
  // Walk the calendar to the first day whose doses the quantity no longer covers.
  let left = have;
  const first = startDate > today ? daysBetween(today, startDate) : 0;
  for (let day = first; day < MAX_DAYS; day++) {
    if (!isDueOn(repeat, addDays(today, day))) continue;
    // Today's doses already taken or skipped need nothing more.
    const need =
      day === 0
        ? Math.max(0, perDay - (medicine.recorded?.filter((date) => date === today).length ?? 0) * amount)
        : perDay;
    if (left < need) return day;
    left -= need;
  }
  return MAX_DAYS;
}

/** Further ahead than any quantity is worth counting. */
const MAX_DAYS = 3660;

/** Whether more is needed soon. Null when the medicine is not counted. */
export function stockLevel(
  medicine: StockMedicine & Pick<Medicine, 'quantity' | 'active'>,
  today: string,
): 'out' | 'low' | 'enough' | null {
  const { quantity, endDate, active } = medicine;
  if (quantity === null || !active || (endDate != null && endDate < today)) return null;
  if (quantity <= 0) return 'out';
  if (medicine.repeatKind === 'as_needed') {
    const doses = Math.floor(Math.round(quantity * 100) / Math.round(doseAmount(medicine.doseText) * 100));
    return doses <= LOW_DOSES ? 'low' : 'enough';
  }
  const days = daysLeft(quantity, medicine, today);
  if (days === null || days > LOW_DAYS) return 'enough';
  // Enough to see the course out.
  return endDate != null && daysBetween(today, endDate) < days ? 'enough' : 'low';
}

export type StockNote = { text: string; tone: 'normal' | 'warn' | 'bad' };

/** The quantity and expiry lines for a medicine; none when neither is set. */
export function stockNotes(
  medicine: StockMedicine & Pick<Medicine, 'quantity' | 'expiryDate' | 'active'>,
  today: string,
): StockNote[] {
  const notes: StockNote[] = [];
  const { quantity, expiryDate } = medicine;

  if (quantity !== null) {
    const level = stockLevel(medicine, today);
    const days = medicine.active ? daysLeft(quantity, medicine, today) : null;
    const words = strings().stock;
    const left = words.left(formatQuantity(quantity));
    if (quantity <= 0) notes.push({ text: words.none, tone: 'bad' });
    else if (level === 'low' && days !== null) {
      notes.push({
        text: words.leftDays(formatQuantity(quantity), days),
        tone: days <= 3 ? 'bad' : 'warn',
      });
    } else notes.push({ text: left, tone: level === 'low' ? 'warn' : 'normal' });
  }

  if (expiryDate !== null) {
    const words = strings().stock;
    const away = daysBetween(today, expiryDate);
    if (away < 0) notes.push({ text: words.expired(formatDate(expiryDate)), tone: 'bad' });
    else if (away === 0) notes.push({ text: words.today, tone: 'bad' });
    else if (away <= 30) {
      notes.push({ text: away === 1 ? words.tomorrow : words.inDays(away), tone: 'warn' });
    } else notes.push({ text: words.on(formatDate(expiryDate)), tone: 'normal' });
  }
  return notes;
}
