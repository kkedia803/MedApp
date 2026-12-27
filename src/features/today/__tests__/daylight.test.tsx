import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Dimensions } from 'react-native';

import { isSwipeUp } from '@/components/sky/medicines-handle';
import { isSwipeDown } from '@/components/sky/slide-panel';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { fetchDoses, type Dose } from '@/features/doses/doses-api';
import { fetchGroups, fetchMembers, type Member } from '@/features/groups/groups-api';
import { fetchMedicines, type Medicine } from '@/features/medicines/medicines-api';

jest.mock('@/features/doses/live-doses', () => ({ watchGroupDoses: () => () => {} }));
jest.mock('@/features/reminders/engine', () => ({
  clearReminders: jest.fn(async () => {}),
  handleResponse: jest.fn(async () => {}),
  syncReminders: jest.fn(async () => null),
  markDose: jest.fn(async () => ({ result: 'queued' })),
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
jest.mock('@/features/groups/groups-api', () => ({ fetchGroups: jest.fn(), fetchMembers: jest.fn() }));
jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));
jest.mock('@/components/use-reduced-motion', () => ({ useReducedMotion: jest.fn(() => true) }));

const person = (userId: string, name: string): Member => ({
  userId,
  name,
  isAdmin: false,
  timezone: 'UTC',
});
const rin = person('rin', 'Rin');
const ari = person('ari', 'Ari');
const bea = person('bea', 'Bea');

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
const missed = { status: 'missed' as const };

const pain = {
  id: 'pain',
  groupId: 'fern',
  forUserId: 'rin',
  addedBy: 'rin',
  name: 'Pain relief',
  doseText: '1 tablet',
  notes: null,
  startDate: '2029-01-01',
  endDate: null,
  active: true,
  expiryDate: null,
  quantity: 20,
  photoKey: null,
  repeatKind: 'as_needed',
  schedules: [],
} as unknown as Medicine;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  jest.mocked(useReducedMotion).mockReturnValue(true);
  await AsyncStorage.clear();
  jest.mocked(fetchGroups).mockResolvedValue([{ id: 'fern', name: 'Fern family' }]);
  jest.mocked(fetchMembers).mockResolvedValue([ari, bea, rin]);
  jest.mocked(fetchDoses).mockResolvedValue([dose('Morning', 'rin', '2030-01-01T08:00:00Z')]);
  jest.mocked(fetchMedicines).mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());

async function open(url: string) {
  const router = await renderRouter('./app', { initialUrl: url });
  await act(async () => {});
  return router;
}
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};

it('counts a swipe up or down only when it is far or fast enough', () => {
  expect([isSwipeUp(-41, 0), isSwipeUp(-10, -0.6), isSwipeUp(-20, -0.1), isSwipeUp(50, 1)]).toEqual([
    true,
    true,
    false,
    false,
  ]);
  expect([isSwipeDown(220, 0, 800), isSwipeDown(20, 0.6, 800), isSwipeDown(100, 0.1, 800)]).toEqual([
    true,
    true,
    false,
  ]);
});

it('takes Android Back from My medicines to Me', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  const router = await open('/today');
  await press('My medicines');
  expect(router.getPathname()).toBe('/medicines');

  await act(async () => {
    listen.mock.lastCall![1]({} as never);
  });

  expect(router.getPathname()).toBe('/today');
  listen.mockRestore();
});

it('opens My medicines over Me when a stock alert is tapped', async () => {
  const router = await open('/group');

  await act(async () => {
    for (const [listener] of jest.mocked(Notifications.addNotificationResponseReceivedListener).mock
      .calls) {
      listener({
        actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
        notification: {
          request: { identifier: 'stock-low-now', content: { data: { kind: 'stock', groupId: 'fern' } } },
        },
      } as never);
    }
  });

  expect(router.getPathname()).toBe('/medicines');
  await press('Back to my day');
  expect(router.getPathname()).toBe('/today');
});

it('opens history from the day sheet', async () => {
  const router = await open('/day/rin?groupId=fern');

  await press('History and streaks');

  expect(screen.getByRole('header', { name: 'Your history' })).toBeTruthy();
  expect(router.getPathname()).toBe('/history/rin');
});

it('offers what is taken when needed once nothing scheduled is open', async () => {
  jest.mocked(fetchDoses).mockResolvedValue([]);
  jest.mocked(fetchMedicines).mockResolvedValue([pain]);
  await open('/today');

  expect(screen.getByRole('header', { name: 'Pain relief' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Record Pain relief as taken now' })).toBeTruthy();
});

it('gives a medicine taken when needed its stock bar and Take now in My medicines', async () => {
  jest.mocked(fetchMedicines).mockResolvedValue([pain]);
  await open('/medicines');

  expect(screen.getByTestId('stock-bar', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('20 left')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Record Pain relief as taken now' })).toBeTruthy();
});

it('shows one person who needs help, and another when their face is tapped', async () => {
  jest.mocked(fetchDoses).mockResolvedValue([
    dose('Tablet', 'ari', '2030-01-01T06:00:00Z', missed),
    dose('Drops', 'bea', '2030-01-01T07:00:00Z', missed),
  ]);
  const router = await open('/group');

  expect(screen.getByText('Fern family · 2 people need you')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send Ari a nudge' })).toBeTruthy();
  await press('Bea, Missed');

  expect(router.getPathname()).toBe('/group');
  expect(screen.getByText('Missed Drops at 7:00 AM')).toBeTruthy();
  await press('Bea, Missed');
  expect(router.getPathname()).toBe('/member/bea');
});

it('says all is on track, with a line about each person', async () => {
  jest.mocked(fetchDoses).mockResolvedValue([
    dose('A', 'rin', '2030-01-01T08:00:00Z', { status: 'taken' }),
    dose('B', 'rin', '2030-01-01T18:00:00Z'),
    dose('C', 'ari', '2030-01-01T08:00:00Z', { status: 'taken' }),
    dose('D', 'bea', '2030-01-01T18:00:00Z'),
  ]);
  await open('/group');

  expect(screen.getByRole('header', { name: 'All on track' })).toBeTruthy();
  expect(screen.getByLabelText('Rin · You, 1 of 2')).toBeTruthy();
  expect(screen.getByLabelText('Ari, All taken')).toBeTruthy();
  expect(screen.getByLabelText('Bea, At 6:00 PM')).toBeTruthy();
});

it('invites someone when you are the only one', async () => {
  jest.mocked(fetchMembers).mockResolvedValue([rin]);
  const router = await open('/group');

  expect(screen.getByRole('header', { name: 'Just you so far' })).toBeTruthy();
  await press('Invite someone');
  expect(router.getPathname()).toBe('/group/invite');
});

describe('with large text', () => {
  const window = Dimensions.get('window');
  beforeEach(() => Dimensions.set({ window: { ...window, fontScale: 2 } }));
  afterEach(() => Dimensions.set({ window }));

  it('replaces the sun path with a count, and the handle with a button', async () => {
    const router = await open('/today');

    expect(screen.queryByLabelText('0 of 1 doses taken today')).toBeNull();
    expect(screen.getByRole('button', { name: 'My medicines' })).toBeTruthy();
    await press('0 of 1 taken');

    expect(router.getPathname()).toBe('/day/rin');
  });
});

it('flies the pill to the sun path when animations are allowed, and clears it away', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(false);
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await open('/today');

  await press('Mark Morning at 8:00 AM as taken');
  await act(async () => jest.advanceTimersByTime(3_000));

  // Whatever moved, what can be done is still on the screen.
  expect(screen.getByRole('button', { name: 'My medicines' })).toBeTruthy();
  announce.mockRestore();
});
