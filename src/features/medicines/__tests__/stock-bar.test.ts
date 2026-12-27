import { shortSchedule } from '../date-time';
import { FULL_BAR, stockShare } from '../medicine-list';
import type { Medicine } from '../medicines-api';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: {} }));
jest.mock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));
jest.mock('@/features/reminders/engine', () => ({}));

const medicine = {
  doseText: '1 tablet',
  active: true,
  quantity: 15,
  repeatKind: 'weekly',
  schedules: [{ id: 's', time: '08:00', days: [] }],
  startDate: '2026-01-01',
  endDate: null,
} as unknown as Medicine;

it('fills the bar by the days left, full at a month', () => {
  expect(FULL_BAR).toBe(30);
  expect(stockShare(medicine, '2026-03-01')).toBe(0.5);
  expect(stockShare({ ...medicine, quantity: 90 }, '2026-03-01')).toBe(1);
  expect(stockShare({ ...medicine, quantity: 0 }, '2026-03-01')).toBe(0);
});

it('counts doses for a medicine taken when needed', () => {
  const asNeeded = { ...medicine, repeatKind: 'as_needed' as const, doseText: '2 tablets', schedules: [] };

  expect(stockShare({ ...asNeeded, quantity: 7 }, '2026-03-01')).toBe(3 / 30);
});

it('draws no bar without a quantity, a time or a current medicine', () => {
  expect(stockShare({ ...medicine, quantity: null }, '2026-03-01')).toBeNull();
  expect(stockShare({ ...medicine, schedules: [] }, '2026-03-01')).toBeNull();
  expect(stockShare({ ...medicine, active: false }, '2026-03-01')).toBeNull();
});

it('writes a schedule shortly', () => {
  const at = (time: string, days: number[] = []) => ({ time, days });

  expect(shortSchedule([at('08:00')])).toBe('08:00');
  expect(shortSchedule([at('08:00'), at('20:00')])).toBe('08:00 and 20:00');
  expect(shortSchedule([at('18:00', [1, 4])])).toBe('Mon, Thu · 18:00');
  expect(shortSchedule([at('14:00')], { repeatKind: 'interval', repeatEvery: 3 })).toBe(
    'Every 3 days · 14:00',
  );
  expect(shortSchedule([at('09:00')], { repeatKind: 'monthly', startDate: '2026-01-05' })).toBe(
    'Monthly on day 5 · 09:00',
  );
  expect(shortSchedule([], { repeatKind: 'as_needed' })).toBe('Only when needed');
  expect(shortSchedule([])).toBe('No times set');
});
