// Which low-stock and expiry alerts to show or schedule. Pure, so it can be tested.
// Alerts say that there is something to look at, never which medicine or whose.

import type { Medicine } from '@/features/medicines/medicines-api';
import { doseAmount, stockLevel } from '@/features/medicines/stock';

export type AlertKind = 'low' | 'expiry';

/** What has been said about one medicine. */
export type Said = {
  stock?: { level: 'low' | 'out'; quantity: number };
  /** By days before the date: when that mark's alert fires or fired. */
  expiry?: { date: string; at: Record<string, number> };
};

export type StockPlan = {
  /** Shown at once. */
  show: AlertKind[];
  /** Every expiry alert that should be waiting, soonest first. */
  schedule: { identifier: string; fireAt: number }[];
  cancel: string[];
  /** The home group to open from an alert: by kind for those shown, else by identifier. */
  groups: Record<string, string | null>;
  said: Record<string, Said>;
};

export const STOCK_PREFIX = 'stock-';
export const stockIdentifier = (kind: AlertKind, date: string) => `${STOCK_PREFIX}${kind}-${date}`;

/** Days before the expiry date, earliest mark first. */
const MARKS = [30, 7, 0];
/** Phone time. */
const HOUR = 10;
/** Android limits alarms; later ones are added as these fire. */
const MAX_SCHEDULED = 20;
const IMMINENT_MS = 5_000;

const pad = (value: number) => String(value).padStart(2, '0');
const localDate = (at: Date) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

function markTime(date: string, before: number): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day - before, HOUR);
}

/** When a waiting expiry alert is due; null for any other identifier. */
export function expiryFireAt(identifier: string): number | null {
  const prefix = stockIdentifier('expiry', '');
  const date = identifier.slice(prefix.length);
  if (!identifier.startsWith(prefix) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return markTime(date, 0).getTime();
}

type Input = {
  now: number;
  /** The active medicines the person is told about: their own and ones they added. */
  medicines: Medicine[];
  said: Record<string, Said>;
  /** Identifiers of notifications that are scheduled and have not fired. */
  scheduled: string[];
};

function stockSaid(medicine: Medicine, previous: Said['stock'], today: string) {
  const { quantity } = medicine;
  const level = stockLevel(medicine, today);
  if (level === null || quantity === null) return { stock: undefined, alert: false };
  // Refilled, rather than one dose undone: forget what was said.
  const kept =
    previous && quantity - previous.quantity <= doseAmount(medicine.doseText) + 0.001
      ? previous
      : undefined;
  if (level === 'enough') return { stock: kept && { ...kept, quantity }, alert: false };
  const alert = !kept || (kept.level === 'low' && level === 'out');
  return { stock: { level: alert ? level : kept.level, quantity }, alert };
}

export function planStockAlerts({ now, medicines, said, scheduled }: Input): StockPlan {
  const today = localDate(new Date(now));
  const show = new Set<AlertKind>();
  const waiting = new Map<string, number>();
  const next: Record<string, Said> = {};
  const upcoming: { id: string; mark: number; fireAt: number; identifier: string }[] = [];
  // Due, but perhaps not delivered yet: without exact alarms Android holds them back.
  const due = new Set<string>();
  const groups: Record<string, string | null> = {};

  for (const medicine of medicines) {
    if (!medicine.active) continue;
    const previous = said[medicine.id];
    const entry: Said = {};
    const { stock, alert } = stockSaid(medicine, previous?.stock, today);
    if (stock) entry.stock = stock;
    if (alert) {
      show.add('low');
      groups.low ??= medicine.groupId;
    }

    const date = medicine.expiryDate;
    // A course that has ended, or ends before the medicine expires, needs no warning.
    const { endDate } = medicine;
    if (date && (endDate === null || (endDate >= today && endDate >= date))) {
      const before = previous?.expiry?.date === date ? previous.expiry.at : {};
      const at: Record<string, number> = {};
      const passed: number[] = [];
      for (const mark of MARKS) {
        const fire = markTime(date, mark);
        const fireAt = fire.getTime();
        if (fireAt - now > IMMINENT_MS) {
          upcoming.push({
            id: medicine.id,
            mark,
            fireAt,
            identifier: stockIdentifier('expiry', localDate(fire)),
          });
        } else {
          passed.push(mark);
          if (before[mark] !== undefined) {
            at[mark] = before[mark];
            due.add(stockIdentifier('expiry', localDate(fire)));
          }
        }
      }
      // Only the latest mark that has gone by is worth saying, and only once.
      const latest = passed.at(-1);
      if (latest !== undefined && at[latest] === undefined) {
        show.add('expiry');
        groups.expiry ??= medicine.groupId;
      }
      for (const mark of passed) at[mark] ??= now;
      entry.expiry = { date, at };
    }
    next[medicine.id] = entry;
  }

  upcoming.sort((a, b) => a.fireAt - b.fireAt);
  for (const { id, mark, fireAt, identifier } of upcoming) {
    if (!waiting.has(identifier) && waiting.size >= MAX_SCHEDULED) continue;
    waiting.set(identifier, fireAt);
    groups[identifier] ??= medicines.find((medicine) => medicine.id === id)!.groupId;
    next[id].expiry!.at[mark] = fireAt;
  }

  return {
    show: [...show],
    schedule: [...waiting].map(([identifier, fireAt]) => ({ identifier, fireAt })),
    cancel: scheduled.filter(
      (each) => each.startsWith(STOCK_PREFIX) && !waiting.has(each) && !due.has(each),
    ),
    groups,
    said: next,
  };
}

/** What stays said once every waiting alert has been cancelled. */
export function withoutUnfired(said: Record<string, Said>, now: number): Record<string, Said> {
  return Object.fromEntries(
    Object.entries(said).map(([id, entry]) => [
      id,
      entry.expiry
        ? {
            ...entry,
            expiry: {
              date: entry.expiry.date,
              at: Object.fromEntries(Object.entries(entry.expiry.at).filter(([, at]) => at <= now)),
            },
          }
        : entry,
    ]),
  );
}
