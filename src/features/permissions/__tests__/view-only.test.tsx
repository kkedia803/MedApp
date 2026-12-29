import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { fetchDoses, type Dose } from '@/features/doses/doses-api';
import { fetchGroups, fetchMemberships, type Member } from '@/features/groups/groups-api';
import { fetchMedicine, fetchMedicines, type Medicine } from '@/features/medicines/medicines-api';

import { inGroup } from '../../../../jest/people';
import { fetchCare } from '../permissions-api';

// The real routes, signed in as Rin, who may view Ari's medicines and not edit them.

jest.mock('@/features/doses/live-doses', () => ({ watchDoses: () => () => {} }));
jest.mock('@/features/reminders/engine', () => ({
  clearReminders: jest.fn(async () => {}),
  handleResponse: jest.fn(async () => {}),
  syncReminders: jest.fn(async () => null),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-localization', () => ({
  getCalendars: () => [{ timeZone: 'UTC', uses24hourClock: false }],
}));
jest.mock('@/features/auth/auth-provider', () => {
  const auth = {
    status: 'ready',
    profile: { id: 'rin', display_name: 'Rin', phone: null, timezone: 'UTC' },
    signOut: jest.fn(),
  };
  return { AuthProvider: ({ children }: { children: ReactNode }) => children, useAuth: () => auth };
});
jest.mock('@/features/doses/doses-api', () => ({ fetchDoses: jest.fn() }));
jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@/features/groups/groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMemberships: jest.fn(),
}));
jest.mock('@/features/permissions/permissions-api', () => ({ fetchCare: jest.fn() }));
jest.mock('@/features/medicines/medicines-api', () => ({
  fetchMedicines: jest.fn(),
  fetchMedicine: jest.fn(),
  newMedicineId: () => 'new-id',
}));

const person = (userId: string, name: string): Member => ({
  userId,
  name,
  isAdmin: false,
  timezone: 'UTC',
});
const NOW = Date.parse('2030-01-01T09:00:00Z');
const dose: Dose = {
  id: 'evening',
  userId: 'ari',
  medicineId: 'tablet',
  scheduledAt: Date.parse('2030-01-01T09:30:00Z'),
  status: 'pending',
  revision: 0,
  actedBy: null,
  actedAt: null,
  medicine: 'Evening tablet',
  doseText: '1 tablet',
};
const tablet: Medicine = {
  id: 'tablet',
  groupId: 'fern',
  forUserId: 'ari',
  // Someone Rin shares no group with.
  addedBy: 'stranger',
  name: 'Evening tablet',
  doseText: '1 tablet',
  notes: null,
  startDate: '2029-01-01',
  endDate: null,
  active: true,
  expiryDate: null,
  quantity: null,
  photoKey: null,
  schedules: [{ id: 's', time: '09:30', days: [] }],
};
const relief: Medicine = {
  ...tablet,
  id: 'relief',
  name: 'Pain relief',
  repeatKind: 'as_needed',
  schedules: [],
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(fetchGroups).mockResolvedValue([{ id: 'fern', name: 'Fern family' }]);
  jest
    .mocked(fetchMemberships)
    .mockResolvedValue(inGroup('fern', [person('ari', 'Ari'), person('rin', 'Rin')]));
  jest.mocked(fetchCare).mockResolvedValue({ editors: [], editable: [] });
  jest.mocked(fetchDoses).mockResolvedValue([dose]);
  jest.mocked(fetchMedicines).mockResolvedValue([tablet, relief]);
  jest.mocked(fetchMedicine).mockResolvedValue(tablet);
});
afterEach(() => jest.useRealTimers());

async function open(url: string) {
  const router = await renderRouter('./app', { initialUrl: url });
  await act(async () => {});
  return router;
}
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const button = (name: string | RegExp) => screen.queryByRole('button', { name });

it("shows their day on the card, with Remind and nothing that changes it", async () => {
  await open('/member/ari');

  expect(screen.getByText('View only. Ari decides who can edit.')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Evening tablet' })).toBeTruthy();
  expect(screen.getByText('Remind Ari')).toBeTruthy();
  expect(screen.queryByText('Mark taken for Ari')).toBeNull();
  expect(button(/^Mark /)).toBeNull();
});

it('lists their medicines inside the card without adding, opening or taking', async () => {
  await open('/member/ari');
  await press("Ari's medicines");

  expect(screen.getByText('Pain relief')).toBeTruthy();
  expect(screen.getAllByText('Added by Someone else')).toHaveLength(2);
  expect(button(/^Add medicine/)).toBeNull();
  expect(button(/^Edit /)).toBeNull();
  expect(button(/as taken now$/)).toBeNull();
});

it('offers only a nudge on a dose in the day sheet', async () => {
  await open('/day/ari');

  expect(screen.getByText('View only. Ari decides who can edit.')).toBeTruthy();
  expect(button(/^Nudge Ari about Evening tablet/)).toBeTruthy();
  expect(button(/^Mark /)).toBeNull();
  expect(button(/as taken now$/)).toBeNull();
});

it('does not open a medicine for editing from a link', async () => {
  await open('/medicine/tablet/edit');

  expect(screen.getByText("You can view but not edit Ari's medicines.")).toBeTruthy();
  expect(screen.queryByLabelText('Medicine name')).toBeNull();
});

it('does not offer them when adding a medicine', async () => {
  await open('/medicine/add?memberId=ari');

  expect(screen.getByLabelText('For Rin')).toBeChecked();
  expect(screen.queryByLabelText('For Ari')).toBeNull();
});

it('gives all of it back once they allow editing', async () => {
  jest.mocked(fetchCare).mockResolvedValue({ editors: [], editable: ['ari'] });
  await open('/member/ari');

  expect(screen.getByText('Mark taken for Ari')).toBeTruthy();
  expect(screen.queryByText('View only. Ari decides who can edit.')).toBeNull();
});
