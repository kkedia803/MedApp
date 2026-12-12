import { fireEvent, render, screen } from '@testing-library/react-native';

import { supabase } from '@/lib/supabase';

import { fetchHistory, PAGE } from '../history-api';
import { MemberHistory } from '../member-history';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const NOW = Date.parse('2030-01-10T12:00:00Z');

const row = (at: string, status: string) => ({
  id: at,
  scheduled_at: at,
  status,
  medicines: { name: 'Morning tablet', dose_text: '1 tablet' },
});

const range = jest.fn();
/** Answers each page request with the next of `pages`; an Error is a failed read. */
function serve(...pages: (ReturnType<typeof row>[] | Error)[]) {
  range.mockReset();
  for (const page of pages) {
    range.mockReturnValueOnce(
      page instanceof Error ? { data: null, error: page } : { data: page, error: null },
    );
  }
  jest.mocked(supabase.from).mockImplementation(() => {
    let reply: unknown;
    const query = {
      select: () => query,
      eq: () => query,
      gte: () => query,
      lte: () => query,
      order: () => query,
      range: (from: number, to: number) => {
        reply = range(from, to);
        return query;
      },
      abortSignal: () => query,
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(reply).then(resolve),
    };
    return query as never;
  });
}

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

const history = () => (
  <MemberHistory groupId="fern" memberId="ari" timezone="UTC" changeKey="" />
);

it('reads every page', async () => {
  const full = Array.from({ length: PAGE }, () => row('2030-01-09T08:00:00Z', 'taken'));
  serve(full, [row('2030-01-08T08:00:00Z', 'missed')]);

  expect(await fetchHistory('fern', 'ari', NOW)).toHaveLength(PAGE + 1);
  expect(range.mock.calls).toEqual([
    [0, PAGE - 1],
    [PAGE, 2 * PAGE - 1],
  ]);
});

it('shows the streaks, and the past days on request', async () => {
  serve([
    row('2030-01-09T08:00:00Z', 'taken'),
    row('2030-01-08T08:00:00Z', 'taken'),
    row('2030-01-07T08:00:00Z', 'pending'),
  ]);
  await render(history());

  expect(await screen.findByText('Current streak: 2 days')).toBeTruthy();
  expect(screen.getByText('Best streak: 2 days')).toBeTruthy();
  expect(screen.queryByText('Wednesday, 9 January')).toBeNull();
  await fireEvent.press(screen.getByText('Show past days'));

  expect(screen.getByText('Wednesday, 9 January')).toBeTruthy();
  expect(screen.getAllByText('08:00 · Morning tablet · 1 tablet')).toHaveLength(3);
  // Still pending in the database, but long past.
  expect(screen.getByLabelText('Missed')).toBeTruthy();
});

it('offers a retry when it cannot be read', async () => {
  serve(new Error('offline'), []);
  await render(history());

  await fireEvent.press(await screen.findByText('Try again'));

  expect(await screen.findByText('No earlier doses yet.')).toBeTruthy();
  expect(screen.getByText('Current streak: 0 days')).toBeTruthy();
});
