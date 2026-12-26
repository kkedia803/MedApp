// Quantity left and expiry, as the medicine list says them. How much one dose takes out
// is decided by the database (private.dose_amount); doseAmount here is the same rule, so
// the "days left" estimate agrees with what is actually taken out.

import { formatDate } from './date-time';
import type { Medicine } from './medicines-api';

/** Strengths, not counts: "500 mg" is one 500 mg tablet. */
const STRENGTH_UNITS = new Set([
  'mg', 'mcg', 'ug', 'g', 'gm', 'gram', 'grams', 'milligram', 'milligrams', 'iu', 'meq', 'mmol', '%',
]);

/** The number a dose text starts with ("2 tablets" is 2, "1/2 tablet" 0.5), else 1. */
export function doseAmount(doseText: string): number {
  const fraction = /^\s*(\d{1,4})\s*\/\s*(\d{1,4})(?!\d)\s*([\p{L}%]*)/u.exec(doseText);
  const plain = /^\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d)\s*([\p{L}%]*)/u.exec(doseText);
  let amount: number | undefined;
  let word = '';
  if (fraction && Number(fraction[2]) > 0) {
    amount = Number(fraction[1]) / Number(fraction[2]);
    word = fraction[3];
  } else if (plain) {
    amount = Number(plain[1]);
    word = plain[2];
  }
  if (amount === undefined || amount <= 0 || STRENGTH_UNITS.has(word.toLowerCase())) return 1;
  return Math.max(Math.round(amount * 100) / 100, 0.01);
}

/** A quantity as people write it: "30", "2.5", never "30.00". */
export const formatQuantity = (quantity: number) => String(Math.round(quantity * 100) / 100);

/**
 * How many days the quantity lasts, counted in whole hundredths so that 0.3 left at 0.1 three
 * times a day is 1 day, not 0. A time of day on a day of the week counts once, however many
 * schedules list it, as the server creates one dose for it.
 */
export function daysLeft(
  quantity: number,
  medicine: Pick<Medicine, 'doseText' | 'schedules'>,
): number | null {
  const slots = new Set<string>();
  for (const schedule of medicine.schedules) {
    const days = schedule.days.length === 0 ? [1, 2, 3, 4, 5, 6, 7] : schedule.days;
    for (const day of days) slots.add(`${schedule.time.slice(0, 5)}|${day}`);
  }
  const perWeek = slots.size * Math.round(doseAmount(medicine.doseText) * 100);
  if (perWeek === 0) return null;
  return Math.floor((Math.round(quantity * 100) * 7) / perWeek);
}

const dayNumber = (value: string) => Math.round(Date.parse(`${value}T00:00:00Z`) / 86_400_000);

export type StockNote = { text: string; tone: 'normal' | 'warn' | 'bad' };

/** The quantity and expiry lines for a medicine; none when neither is set. */
export function stockNotes(
  medicine: Pick<Medicine, 'quantity' | 'expiryDate' | 'doseText' | 'schedules' | 'active'>,
  today: string,
): StockNote[] {
  const notes: StockNote[] = [];
  const { quantity, expiryDate } = medicine;

  if (quantity !== null) {
    const days = medicine.active ? daysLeft(quantity, medicine) : null;
    if (quantity <= 0) notes.push({ text: 'None left', tone: 'bad' });
    else if (days !== null && days <= 7) {
      notes.push({
        text: `${formatQuantity(quantity)} left, about ${days} ${days === 1 ? 'day' : 'days'}`,
        tone: days <= 3 ? 'bad' : 'warn',
      });
    } else notes.push({ text: `${formatQuantity(quantity)} left`, tone: 'normal' });
  }

  if (expiryDate !== null) {
    const away = dayNumber(expiryDate) - dayNumber(today);
    if (away < 0) notes.push({ text: `Expired ${formatDate(expiryDate)}`, tone: 'bad' });
    else if (away === 0) notes.push({ text: 'Expires today', tone: 'bad' });
    else if (away <= 30) {
      notes.push({
        text: away === 1 ? 'Expires tomorrow' : `Expires in ${away} days`,
        tone: 'warn',
      });
    } else notes.push({ text: `Expires ${formatDate(expiryDate)}`, tone: 'normal' });
  }
  return notes;
}
