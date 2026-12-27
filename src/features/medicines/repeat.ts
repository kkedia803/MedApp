// The kinds of repeat. The database decides which doses exist (private.slots_on); isDueOn
// is the same rule, for the "days left" estimate.

export type RepeatKind = 'weekly' | 'interval' | 'monthly' | 'as_needed';

export const REPEAT_KINDS: RepeatKind[] = ['weekly', 'interval', 'monthly', 'as_needed'];

/** The database takes these for "every N days". */
export const MIN_EVERY = 2;
export const MAX_EVERY = 90;

const dayNumber = (value: string) => Math.round(Date.parse(`${value}T00:00:00Z`) / 86_400_000);

/** Days from `from` to `to`, both "YYYY-MM-DD". */
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

export const addDays = (date: string, days: number) =>
  new Date((dayNumber(date) + days) * 86_400_000).toISOString().slice(0, 10);

/** For "every N days" and monthly medicines: whether `date` is one of its days. */
export function isDueOn(
  repeat: { kind: 'interval' | 'monthly'; every: number; startDate: string },
  date: string,
): boolean {
  if (repeat.kind === 'interval') {
    const since = daysBetween(repeat.startDate, date);
    return since >= 0 && since % repeat.every === 0;
  }
  if (date < repeat.startDate) return false;
  // The start date's day of the month, or the last day of a shorter month.
  const [year, month, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day === Math.min(Number(repeat.startDate.slice(8)), last);
}
