import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DuplicateCard } from '../duplicate-card';
import { firstDuplicate } from '../duplicates';
import { type Medicine, stopMedicine } from '../medicines-api';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));
jest.mock('../medicines-api', () => ({ stopMedicine: jest.fn() }));
jest.mock('@/features/reminders/events', () => ({ requestReminderSync: jest.fn() }));

const medicine = (id: string, name: string, time: string, changes: Partial<Medicine> = {}) =>
  ({
    id,
    groupId: 'fern',
    forUserId: 'rin',
    addedBy: 'rin',
    name,
    doseText: '1 tablet',
    notes: null,
    startDate: '2026-01-01',
    endDate: null,
    active: true,
    expiryDate: null,
    quantity: null,
    photoKey: null,
    schedules: [{ id: `s${id}`, time, days: [] }],
    ...changes,
  }) as Medicine;

const morning = medicine('a', 'Vitamin D', '08:00');
const night = medicine('b', ' vitamin  d ', '21:00');
const onChanged = jest.fn();

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(stopMedicine).mockResolvedValue();
  await AsyncStorage.clear();
});

it('finds two active ones of a name, however typed, and nothing else', () => {
  const none = new Set<string>();

  expect(firstDuplicate([morning, night], none)).toEqual([morning, night]);
  expect(firstDuplicate([morning, { ...night, active: false }], none)).toBeUndefined();
  expect(firstDuplicate([morning, { ...night, forUserId: 'ari' }], none)).toBeUndefined();
  expect(firstDuplicate([morning, medicine('c', 'Vitamin C', '08:00')], none)).toBeUndefined();
  expect(firstDuplicate([morning, night], new Set(['a|b']))).toBeUndefined();
});

async function show() {
  const view = await render(
    <DuplicateCard viewerId="rin" medicines={[morning, night]} onChanged={onChanged} />,
  );
  await act(async () => {});
  return view;
}

it('shows both, and stops the other only after asking', async () => {
  await show();
  expect(screen.getByText('These look the same')).toBeTruthy();
  expect(screen.getByText('1 tablet · 08:00')).toBeTruthy();
  expect(screen.getByText('1 tablet · 21:00')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: /^Keep Vitamin D, .*08:00/ }));
  expect(stopMedicine).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Stop the other one'));

  expect(jest.mocked(stopMedicine).mock.calls).toEqual([['b']]);
  expect(onChanged).toHaveBeenCalled();
});

it('never stops anything when they are called different, and remembers it', async () => {
  const first = await show();
  await fireEvent.press(screen.getByText("They're different"));
  expect(screen.queryByText('These look the same')).toBeNull();
  await first.unmount();

  await show();

  expect(screen.queryByText('These look the same')).toBeNull();
  expect(stopMedicine).not.toHaveBeenCalled();
});
