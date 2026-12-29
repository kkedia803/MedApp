import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { BackHandler } from 'react-native';

import { tintOf } from '@/components/avatar';
import { fetchDoses, type Dose } from '@/features/doses/doses-api';
import { fetchGroups, fetchMemberships, type Member } from '@/features/groups/groups-api';
import { markDose } from '@/features/reminders/engine';
import { inGroup } from '../../../../jest/people';

// Me does not wait for a save, and another person's day is a card, not a screen like yours.

jest.mock('@/features/doses/live-doses', () => ({ watchDoses: () => () => {} }));
jest.mock('@/features/reminders/engine', () => ({
  clearReminders: jest.fn(async () => {}),
  handleResponse: jest.fn(async () => {}),
  syncReminders: jest.fn(async () => null),
  markDose: jest.fn(),
}));
jest.mock('@/features/reminders/store', () => ({
  ...jest.requireActual('@/features/reminders/store'),
  queuedFor: jest.fn(async () => new Map()),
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
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(async () => ({ editors: ['ari', 'bea'], editable: ['ari', 'bea'] })),
  setCanEdit: jest.fn(),
}));
jest.mock('@/features/groups/groups-api', () => ({ fetchGroups: jest.fn(), fetchMemberships: jest.fn() }));
jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));

const person = (userId: string, name: string): Member => ({
  userId,
  name,
  isAdmin: false,
  timezone: 'UTC',
});
const NOW = Date.parse('2030-01-01T09:00:00Z');
const dose = (id: string, userId: string, at: string, changes: Partial<Dose> = {}): Dose => ({
  id,
  userId,
  scheduledAt: Date.parse(at),
  status: 'pending',
  revision: 0,
  actedBy: null,
  actedAt: null,
  medicine: id,
  doseText: '1 tablet',
  ...changes,
});

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(fetchGroups).mockResolvedValue([{ id: 'fern', name: 'Fern family' }]);
  jest.mocked(fetchMemberships).mockResolvedValue(inGroup('fern', [person('ari', 'Ari'), person('rin', 'Rin')]));
  jest.mocked(fetchDoses).mockResolvedValue([
    dose('Morning', 'rin', '2030-01-01T08:00:00Z'),
    dose('Second', 'rin', '2030-01-01T09:00:00Z'),
    dose('Evening', 'ari', '2030-01-01T09:30:00Z'),
    dose('Night', 'ari', '2030-01-01T09:45:00Z'),
  ]);
  // The server has not answered yet.
  jest.mocked(markDose).mockReset().mockReturnValue(new Promise(() => {}));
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
const later = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const title = (name: string) => screen.queryByRole('header', { name });

it('shows the next dose at the tap, before the save is answered', async () => {
  await open('/today');

  await press('Mark Morning at 8:00 AM as taken');

  expect(title('Second')).toBeTruthy();
  expect(screen.getByText('1 of 2 taken')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Mark Second at 9:00 AM as taken' })).toBeEnabled();
});

it('records one dose for a double tap, and the next one once the tap is its own', async () => {
  await open('/today');

  await press('Mark Morning at 8:00 AM as taken');
  await press('Mark Second at 9:00 AM as taken');

  expect(markDose).toHaveBeenCalledTimes(1);
  expect(title('Second')).toBeTruthy();

  await later(600);
  await press('Mark Second at 9:00 AM as taken');
  expect(markDose).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('header', { name: 'All done' })).toBeTruthy();
});

it('brings the dose back, with the message, when the save fails', async () => {
  jest.mocked(markDose).mockResolvedValueOnce({ result: 'failed' });
  await open('/today');

  await press('Mark Morning at 8:00 AM as taken');

  expect(title('Morning')).toBeTruthy();
  expect(screen.getByText("Couldn't save this dose.")).toBeTruthy();
  await press('Try again for Morning at 8:00 AM');
  expect(markDose).toHaveBeenCalledTimes(2);
});

describe("another person's card", () => {
  async function card() {
    const router = await open('/group');
    await fireEvent.press(screen.getByLabelText(/^Ari, /));
    await act(async () => {});
    return router;
  }

  it('is named and coloured as theirs, over Family, with no tabs', async () => {
    const router = await card();

    expect(router.getPathname()).toBe('/member/ari');
    expect(screen.getByRole('header', { name: "Ari's day" })).toBeTruthy();
    const header = screen.getByTestId('person-header');
    expect(header.props.style).toContainEqual({ backgroundColor: tintOf('ari') });
    expect(screen.queryAllByRole('tab')).toEqual([]);
    expect(screen.getByText('Mark taken for Ari')).toBeTruthy();

    await press('Back to Family');
    await later(300);
    expect(router.getPathname()).toBe('/group');
  });

  it('asks by name, then moves on at once', async () => {
    await card();

    await press("Mark Ari's Evening at 9:30 AM as taken");
    expect(markDose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Mark taken'));
    await act(async () => {});

    expect(markDose).toHaveBeenCalledTimes(1);
    expect(title('Night')).toBeTruthy();
  });

  it('opens their medicines inside, and Android Back leaves them first, then the card', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    const router = await card();
    const back = async () => {
      await act(async () => {
        listen.mock.lastCall![1]({} as never);
      });
      await later(300);
    };

    await press("Ari's medicines");
    expect(screen.getByRole('header', { name: "Ari's medicines" })).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');

    await back();
    expect(title("Ari's medicines")).toBeNull();
    expect(router.getPathname()).toBe('/member/ari');

    await back();
    expect(router.getPathname()).toBe('/group');
    listen.mockRestore();
  });

  it('is never shown for yourself', async () => {
    const router = await open('/member/rin?groupId=fern');

    expect(router.getPathname()).toBe('/today');
  });
});
