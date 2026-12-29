import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { AccessibilityInfo, BackHandler } from 'react-native';

import { fetchGroups, fetchMemberships, type Member } from '@/features/groups/groups-api';
import { dismissPrompt, readQueue } from '@/features/reminders/store';
import { inGroup } from '../../../../jest/people';

// The real routes, data loading and reminder engine, signed in as Rin, with only
// Supabase replaced by a small stand-in for the doses table and set_dose_status.

type Row = {
  id: string;
  group_id: string;
  for_user_id: string;
  scheduled_at: string;
  status: string;
  revision: number;
  acted_by: string | null;
  acted_at: string | null;
  medicines: { name: string; dose_text: string };
};

const mockDb = {
  doses: [] as Row[],
  /** No reads; no writes. */
  readsFail: false,
  offline: false,
  /** The next change is refused with this code. */
  refusal: null as string | null,
  calls: [] as { p_dose_id: string; p_status: string; p_revision: number }[],
  /** The open Realtime channels. */
  channels: new Set<MockChannel>(),
};

type MockChannel = {
  /** A dose or medicine changed. */
  change: () => void;
  system: (message: object) => void;
  status: (status: string) => void;
};

jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@/lib/supabase', () => {
  function from() {
    const tests: ((row: Record<string, unknown>) => boolean)[] = [];
    let single = false;
    const result = () => {
      if (mockDb.readsFail || mockDb.offline) return { data: null, error: { code: '' } };
      const rows = mockDb.doses.filter((row) => tests.every((test) => test(row)));
      // A copy, as over the network.
      const data = JSON.parse(JSON.stringify(rows));
      return { data: single ? (data[0] ?? null) : data, error: null };
    };
    const query = {
      select: () => query,
      gte: () => query,
      lte: () => query,
      order: () => query,
      limit: () => query,
      range: () => query,
      abortSignal: () => query,
      eq: (column: string, value: unknown) => {
        tests.push((row) => row[column] === value);
        return query;
      },
      in: (column: string, values: unknown[]) => {
        tests.push((row) => values.includes(row[column]));
        return query;
      },
      maybeSingle: () => {
        single = true;
        return query;
      },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return query;
  }

  function setStatus(args: (typeof mockDb.calls)[number]) {
    mockDb.calls.push(args);
    const fail = (code: string) => ({ data: null, error: { code } });
    if (mockDb.offline) return fail('');
    if (mockDb.refusal) return fail(mockDb.refusal);
    const row = mockDb.doses.find((each) => each.id === args.p_dose_id);
    if (!row) return fail('PT404');
    if (row.status !== args.p_status) {
      if (row.revision !== args.p_revision) return fail('PT409');
      const undo = args.p_status === 'pending';
      row.status = args.p_status;
      row.acted_by = undo ? null : 'rin';
      row.acted_at = undo ? null : new Date().toISOString();
      row.revision += 1;
    }
    return { data: { ...row }, error: null };
  }

  function channel() {
    const each = {
      change: () => {},
      system: (_message: object) => {},
      status: (_status: string) => {},
      on: (type: string, _filter: unknown, listener: (message?: object) => void) => {
        if (type === 'postgres_changes') each.change = listener;
        if (type === 'system') each.system = listener;
        return each;
      },
      subscribe: (callback: (status: string) => void) => {
        each.status = callback;
        mockDb.channels.add(each);
        return each;
      },
    };
    return each;
  }

  return {
    supabase: {
      from,
      channel,
      removeChannel: (each: MockChannel) => mockDb.channels.delete(each),
      realtime: { setAuth: async () => {} },
      rpc: (_name: string, args: (typeof mockDb.calls)[number]) => ({
        abortSignal: async () => setStatus(args),
      }),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'rin' } } }, error: null }),
      },
    },
  };
});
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
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(async () => ({ editors: ['ari', 'bea'], editable: ['ari', 'bea'] })),
  setCanEdit: jest.fn(),
}));
jest.mock('@/features/groups/groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMemberships: jest.fn(),
}));
jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));

const rin: Member = { userId: 'rin', name: 'Rin', isAdmin: true, timezone: 'UTC' };
const ari: Member = { userId: 'ari', name: 'Ari', isAdmin: false, timezone: 'Asia/Kolkata' };

/** Tuesday 09:00 UTC, which is 14:30 for Ari. */
const NOW = Date.parse('2030-01-01T09:00:00Z');

function dose(id: string, userId: string, at: string, changes: Partial<Row> = {}): Row {
  return {
    id,
    group_id: 'fern',
    for_user_id: userId,
    scheduled_at: new Date(at).toISOString(),
    status: 'pending',
    revision: 0,
    acted_by: null,
    acted_at: null,
    medicines: { name: id, dose_text: '1 tablet' },
    ...changes,
  };
}

const takenBy = (actor: string | null, at: string): Partial<Row> => ({
  status: 'taken',
  revision: 1,
  acted_by: actor,
  acted_at: new Date(at).toISOString(),
});

const row = (id: string) => mockDb.doses.find((each) => each.id === id)!;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  await AsyncStorage.clear();
  Object.assign(mockDb, { readsFail: false, offline: false, refusal: null, calls: [] });
  mockDb.channels.clear();
  mockDb.doses = [
    dose('Morning', 'rin', '2030-01-01T08:00:00Z'),
    dose('Yesterday', 'rin', '2029-12-31T08:00:00Z'),
    dose('Evening', 'ari', '2030-01-01T09:30:00Z'),
  ];
  jest.mocked(fetchGroups).mockResolvedValue([{ id: 'fern', name: 'Fern family' }]);
  jest.mocked(fetchMemberships).mockResolvedValue(inGroup('fern', [ari, rin]));
});

afterEach(() => jest.useRealTimers());

const open = (initialUrl: string) => renderRouter('./app', { initialUrl });
const press = (text: string) => fireEvent.press(screen.getByText(text));
const pressLabel = (name: string) => fireEvent.press(screen.getByLabelText(name));
const find = (text: string | RegExp) => screen.findByText(text);
const later = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** A dose's heading, which is read out as one line. */
const heading = (text: string) => screen.getByLabelText(text);
const findHeading = (text: string) => screen.findByLabelText(text);

/** Me: the next dose in the middle. */
async function today() {
  const router = await open('/today');
  await screen.findByRole('tab', { name: 'My medicines' });
  await act(async () => {});
  return router;
}

/** The day sheet over Me: every dose of the day, each with what can be done. */
async function day() {
  const router = await open('/day/rin?groupId=fern');
  await screen.findByRole('header', { name: 'Your day' });
  await act(async () => {});
  return router;
}

describe('the day sheet', () => {
  beforeEach(() => {
    mockDb.doses = mockDb.doses.filter((each) => each.for_user_id === 'rin');
  });

  it('offers no nudge for your own dose', async () => {
    await today();

    expect(screen.queryByText('Nudge')).toBeNull();
  });

  it('shows your own doses first, earliest first, with who recorded them', async () => {
    mockDb.doses = [
      dose('Night', 'rin', '2030-01-01T21:00:00Z'),
      dose('Morning', 'rin', '2030-01-01T08:00:00Z', takenBy('ari', '2030-01-01T08:05:00Z')),
      dose('Gone', 'rin', '2030-01-01T08:30:00Z', takenBy(null, '2030-01-01T08:35:00Z')),
      dose('Yesterday', 'rin', '2029-12-31T23:59:00Z'),
      dose('Tomorrow', 'rin', '2030-01-02T00:00:00Z'),
      dose('Evening', 'ari', '2030-01-01T09:30:00Z'),
      dose('Early', 'ari', '2030-01-01T01:30:00Z'),
    ];
    await day();

    // Every dose of the day, in the order they are due. Other people's are on their own pages.
    expect(screen.getAllByLabelText(/ · 1 tablet$/).map((each) => each.props.accessibilityLabel)).toEqual([
      '8:00 AM · Morning · 1 tablet',
      '8:30 AM · Gone · 1 tablet',
      '9:00 PM · Night · 1 tablet',
    ]);
    expect(screen.getByText('Marked by Ari at 8:05 AM')).toBeTruthy();
    expect(screen.getByText('Marked by Someone else at 8:35 AM')).toBeTruthy();
    expect(screen.getAllByLabelText('Taken')).toHaveLength(2);
  });

  it('marks your own dose at once, at the revision shown, and cancels its reminder', async () => {
    row('Morning').revision = 2;
    await day();

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(mockDb.calls).toEqual([{ p_dose_id: 'Morning', p_status: 'taken', p_revision: 2 }]);
    expect(await find('Marked by Rin at 9:00 AM')).toBeTruthy();
    expect(screen.getByLabelText('Taken')).toBeTruthy();
    expect(screen.getByText('You can undo until 9:05 AM.')).toBeTruthy();
    expect(screen.queryByLabelText('Mark Morning at 8:00 AM as taken')).toBeNull();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('dose-Morning');
  });

  it('skips and undoes', async () => {
    await day();
    await pressLabel('Mark Morning at 8:00 AM as skipped');
    await find('Marked by Rin at 9:00 AM');

    await pressLabel('Undo Skipped for Morning at 8:00 AM');

    expect(mockDb.calls.at(-1)).toEqual({ p_dose_id: 'Morning', p_status: 'pending', p_revision: 1 });
    expect(await screen.findByLabelText('Mark Morning at 8:00 AM as taken')).toBeTruthy();
    expect(screen.queryByText(/^Marked by/)).toBeNull();
  });

  it('withdraws Undo 5 minutes after recording', async () => {
    await day();
    await pressLabel('Mark Morning at 8:00 AM as taken');
    await screen.findByText('Undo');

    await later(5 * 60_000 + 15_000);

    expect(screen.queryByText('Undo')).toBeNull();
    expect(screen.getByText('Marked by Rin at 9:00 AM')).toBeTruthy();
  });

  it('lets you undo what someone else recorded for you, however long ago', async () => {
    mockDb.doses = [
      dose('Morning', 'rin', '2030-01-01T06:00:00Z', takenBy('ari', '2030-01-01T06:00:00Z')),
    ];
    await day();

    await press('Undo');

    expect(await screen.findByLabelText('Mark Morning at 6:00 AM as taken')).toBeTruthy();
  });

  it('keeps a dose that is over an hour away closed until then', async () => {
    mockDb.doses = [dose('Noon', 'rin', '2030-01-01T10:30:00Z')];
    await day();

    expect(screen.getByText('You can record this from 9:30 AM.')).toBeTruthy();
    expect(screen.getByLabelText('Mark Noon at 10:30 AM as taken')).toBeDisabled();
    expect(screen.getByLabelText('Mark Noon at 10:30 AM as skipped')).toBeDisabled();

    await later(30 * 60_000);

    expect(screen.getByLabelText('Mark Noon at 10:30 AM as taken')).toBeEnabled();
  });

  it('says so when the server finds it too early, and changes nothing', async () => {
    mockDb.refusal = 'PT422';
    await day();

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(await find("It's too early to record this dose.")).toBeTruthy();
    expect(screen.getByLabelText('Mark Morning at 8:00 AM as taken')).toBeTruthy();
    expect(await readQueue()).toEqual([]);
  });

  it('keeps a newer record instead of overwriting it, and announces it', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await day();
    Object.assign(row('Morning'), takenBy('ari', '2030-01-01T08:59:00Z'));

    await pressLabel('Mark Morning at 8:00 AM as skipped');

    expect(await find('Not saved: this dose was already changed.')).toBeTruthy();
    expect(await find('Marked by Ari at 8:59 AM')).toBeTruthy();
    expect(row('Morning')).toMatchObject({ status: 'taken', acted_by: 'ari' });
    expect(announce).toHaveBeenCalledWith('Morning at 8:00 AM: Taken, marked by Ari');
  });

  it('refuses a stale undo', async () => {
    await day();
    await pressLabel('Mark Morning at 8:00 AM as taken');
    await screen.findByText('Undo');
    Object.assign(row('Morning'), { status: 'skipped', acted_by: 'ari', revision: 3 });

    await press('Undo');

    expect(await find('Not undone: this record can no longer be undone.')).toBeTruthy();
    expect(await find(/^Marked by Ari/)).toBeTruthy();
    expect(row('Morning').status).toBe('skipped');
  });

  it('drops a row whose dose is no longer scheduled', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await day();
    mockDb.doses = [];

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(await find('No doses today.')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Morning at 8:00 AM. This dose is no longer scheduled.');
  });

  it('keeps an offline mark, shows that it is unsent, and sends it later', async () => {
    await day();
    mockDb.offline = true;

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(
      await find("Not sent yet. MedApp will record it as taken when you're back online."),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Mark Morning at 8:00 AM as taken')).toBeNull();
    expect(await readQueue()).toMatchObject([{ doseId: 'Morning', status: 'taken', revision: 0 }]);

    await pressLabel('Send now for Morning at 8:00 AM');
    expect(await find('Still not sent. Check your connection.')).toBeTruthy();

    mockDb.offline = false;
    await pressLabel('Send now for Morning at 8:00 AM');

    expect(await find('Marked by Rin at 9:00 AM')).toBeTruthy();
    expect(screen.queryByText(/^Not sent yet/)).toBeNull();
    expect(await readQueue()).toEqual([]);
  });

  it('withdraws an unsent mark', async () => {
    await day();
    mockDb.offline = true;
    await pressLabel('Mark Morning at 8:00 AM as skipped');
    await find(/^Not sent yet/);

    await pressLabel('Undo unsent Skipped for Morning at 8:00 AM');

    expect(await screen.findByLabelText('Mark Morning at 8:00 AM as taken')).toBeEnabled();
    expect(await readQueue()).toEqual([]);
  });

  it('keeps the record and offers a retry when an undo cannot be sent', async () => {
    await day();
    await pressLabel('Mark Morning at 8:00 AM as taken');
    await screen.findByText('Undo');
    mockDb.offline = true;

    await press('Undo');
    expect(await find("Couldn't save this dose.")).toBeTruthy();
    expect(screen.getByText('Marked by Rin at 9:00 AM')).toBeTruthy();
    expect(await readQueue()).toEqual([]);

    mockDb.offline = false;
    await press('Try again');

    expect(await screen.findByLabelText('Mark Morning at 8:00 AM as taken')).toBeTruthy();
  });

  it('offers a retry, not an empty state, when doses cannot be read', async () => {
    mockDb.readsFail = true;
    await open('/today');

    expect(await find("Couldn't load today's doses.")).toBeTruthy();
    expect(screen.queryByText('No doses scheduled today.')).toBeNull();

    mockDb.readsFail = false;
    await pressLabel('Try loading doses again');

    expect(await findHeading('Pending, 8:00 AM · Morning · 1 tablet')).toBeTruthy();
    expect(screen.queryByText("Couldn't load today's doses.")).toBeNull();
  });

  it('offers the medicines when nobody has a dose today', async () => {
    mockDb.doses = [];
    const router = await open('/today');

    expect(await find('No doses scheduled today.')).toBeTruthy();
    await press('View medicines');

    expect(router.getPathname()).toBe('/medicines');
  });

  it('reads out that the leading dose was missed', async () => {
    mockDb.doses = [dose('Morning', 'rin', '2030-01-01T06:00:00Z', { status: 'missed' })];
    await today();

    expect(heading('Missed, 6:00 AM · Morning · 1 tablet')).toBeTruthy();
  });

  it('counts a family member’s missed dose on the Family tab, and offers to remind them', async () => {
    mockDb.doses.push(dose('Noon', 'ari', '2030-01-01T06:30:00Z', { status: 'missed' }));
    const router = await today();

    const family = screen.getByRole('tab', { name: 'Family' });
    expect(family.props.accessibilityHint).toBe('one person needs you');
    await fireEvent.press(family);

    expect(await find('Missed Noon at 12:00 PM')).toBeTruthy();
    expect(screen.getByLabelText('Ari, Missed')).toBeTruthy();
    expect(screen.getByLabelText('Send Ari a nudge')).toBeTruthy();
    await pressLabel("Open Ari's day");

    expect(await find("Ari's day")).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');
  });
});

describe("the group on Today", () => {
  const status = (value: string) =>
    act(async () => mockDb.channels.forEach((channel) => channel.status(value)));

  it('shows changes made by others as they arrive', async () => {
    await open('/day/ari?groupId=fern');
    await findHeading('3:00 PM · Evening · 1 tablet');
    Object.assign(row('Evening'), takenBy('ari', '2030-01-01T08:59:00Z'));

    await act(async () => mockDb.channels.forEach((channel) => channel.change()));
    await later(1000);

    expect(await find('Marked by Ari at 2:29 PM')).toBeTruthy();
  });

  it('keeps the rows when updates stop, and reconnects', async () => {
    await day();

    await status('CHANNEL_ERROR');

    expect(screen.getByText('Updates paused. Last updated 9:00 AM.')).toBeTruthy();
    expect(heading('8:00 AM · Morning · 1 tablet')).toBeTruthy();

    Object.assign(row('Morning'), takenBy('ari', '2030-01-01T08:59:00Z'));
    const [before] = mockDb.channels;
    await press('Reconnect');
    await status('SUBSCRIBED');

    expect(await find('Marked by Ari at 8:59 AM')).toBeTruthy();
    expect(screen.queryByText(/^Updates paused/)).toBeNull();
    expect(mockDb.channels.size).toBe(1);
    expect(mockDb.channels.has(before)).toBe(false);
  });

  it('keeps the rows when a reload fails', async () => {
    await day();
    mockDb.readsFail = true;

    await act(async () =>
      mockDb.channels.forEach((channel) =>
        channel.system({ extension: 'postgres_changes', status: 'ok' }),
      ),
    );
    await later(1000);

    expect(await find(/^Updates paused/)).toBeTruthy();
    expect(heading('8:00 AM · Morning · 1 tablet')).toBeTruthy();
  });
});

describe('tapping a reminder', () => {
  const tap = (actionIdentifier: string) =>
    ({
      actionIdentifier,
      notification: {
        date: NOW,
        request: {
          identifier: 'dose-Morning',
          content: {
            data: {
              doseId: 'Morning',
              userId: 'rin',
              revision: 0,
              scheduledAt: NOW,
              medicine: 'Morning',
            },
          },
        },
      },
    }) as unknown as Notifications.NotificationResponse;

  /** Delivers a tap to whoever is listening. */
  const deliver = (response: Notifications.NotificationResponse) =>
    act(async () => {
      for (const [listener] of jest.mocked(Notifications.addNotificationResponseReceivedListener)
        .mock.calls) {
        listener(response);
      }
    });

  it('opens Today from another screen', async () => {
    const router = await open('/member/ari?groupId=fern');
    await find("Ari's day");

    await deliver(tap(Notifications.DEFAULT_ACTION_IDENTIFIER));

    expect(router.getPathname()).toBe('/today');
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });

  it('opens Today when the tap started the app', async () => {
    jest
      .mocked(Notifications.getLastNotificationResponse)
      .mockReturnValueOnce(tap(Notifications.DEFAULT_ACTION_IDENTIFIER));

    const router = await open('/settings');

    expect(await screen.findByRole('tab', { name: 'My medicines' })).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
  });

  it('stays put for the Taken and Snooze buttons', async () => {
    const router = await open('/settings');

    await deliver(tap('snooze'));

    expect(router.getPathname()).toBe('/settings');
  });
});

describe("someone else's dose", () => {
  const question = "Mark Ari's 3:00 PM Evening (1 tablet) as taken?";
  const taken = "Mark Ari's Evening at 3:00 PM as taken";

  beforeEach(() => {
    mockDb.doses = [dose('Evening', 'ari', '2030-01-01T09:30:00Z')];
  });

  async function detail() {
    const router = await open('/day/ari?groupId=fern');
    await findHeading('3:00 PM · Evening · 1 tablet');
    return router;
  }

  it('is shown on their clock and date', async () => {
    await detail();

    expect(screen.getByRole('header', { name: "Ari's day" })).toBeTruthy();
    expect(screen.getByText('1 Jan 2030, Asia/Kolkata')).toBeTruthy();
  });

  it('asks first, and Cancel or Back saves nothing', async () => {
    const back = jest.spyOn(BackHandler, 'addEventListener');
    await detail();

    await pressLabel(taken);
    expect(screen.getByText(question)).toBeTruthy();
    await press('Cancel');
    expect(screen.queryByText(question)).toBeNull();

    await pressLabel(taken);
    const onBack = back.mock.lastCall![1];
    await act(async () => {
      onBack({} as never);
    });
    expect(screen.queryByText(question)).toBeNull();
    expect(mockDb.calls).toEqual([]);
    back.mockRestore();
  });

  it('records after confirming, under your name', async () => {
    await detail();

    await pressLabel(taken);
    await press('Mark taken');

    expect(mockDb.calls).toEqual([{ p_dose_id: 'Evening', p_status: 'taken', p_revision: 0 }]);
    expect(await find('Marked by Rin at 2:30 PM')).toBeTruthy();
    expect(screen.getByText('Undo')).toBeTruthy();
  });

  it('can be nudged from its row', async () => {
    const router = await detail();

    await pressLabel('Nudge Ari about Evening at 3:00 PM');

    expect(router.getPathname()).toBe('/dose/Evening/nudge');
  });

  it('asks in the same way before skipping', async () => {
    await detail();

    await pressLabel("Mark Ari's Evening at 3:00 PM as skipped");
    expect(screen.getByText("Mark Ari's 3:00 PM Evening (1 tablet) as skipped?")).toBeTruthy();
    await press('Mark skipped');

    expect(await find(/^Marked by Rin/)).toBeTruthy();
    expect(row('Evening').status).toBe('skipped');
  });

  it('drops the question when they record it first', async () => {
    await detail();
    await pressLabel(taken);
    Object.assign(row('Evening'), takenBy('ari', '2030-01-01T08:59:00Z'));

    await act(async () => {
      jest.requireActual('@/features/reminders/events').notifyDosesChanged();
    });

    expect(await find('Marked by Ari at 2:29 PM')).toBeTruthy();
    expect(screen.queryByText(question)).toBeNull();
    // Their record: not yours to undo.
    expect(screen.queryByText('Undo')).toBeNull();
    expect(mockDb.calls).toEqual([]);
  });

  it('can be marked offline and is sent as yours later', async () => {
    await detail();
    mockDb.offline = true;

    await pressLabel(taken);
    await press('Mark taken');

    expect(await find(/^Not sent yet/)).toBeTruthy();
    expect(await readQueue()).toMatchObject([{ doseId: 'Evening', userId: 'rin' }]);
  });
});

describe('Me', () => {
  beforeEach(async () => {
    // The offer to set up reminders has been answered.
    await dismissPrompt();
    mockDb.doses = [
      dose('Morning', 'rin', '2030-01-01T08:00:00Z'),
      dose('Noon', 'rin', '2030-01-01T09:45:00Z'),
    ];
  });

  it('records the dose in the middle and moves on to the next, with Undo under it', async () => {
    await today();
    expect(heading('Pending, 8:00 AM · Morning · 1 tablet')).toBeTruthy();
    expect(screen.getByLabelText('0 of 2 doses taken today')).toBeTruthy();

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(await findHeading('Pending, 9:45 AM · Noon · 1 tablet')).toBeTruthy();
    expect(screen.getByText('1 of 2 taken')).toBeTruthy();
    expect(row('Morning').status).toBe('taken');

    // "Not now" is the link for the dose now showing: Undo waits in the day sheet.
    expect(screen.queryByText('Undo Morning')).toBeNull();
  });

  it('offers Undo where the dose in the middle has nothing quieter to offer', async () => {
    row('Noon').scheduled_at = '2030-01-01T12:00:00.000Z';
    await today();
    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(await find('You can record this from 11:00 AM.')).toBeTruthy();
    expect(screen.queryByLabelText('Mark Noon at 12:00 PM as taken')).toBeNull();

    await pressLabel('Undo Taken for Morning at 8:00 AM');

    expect(await findHeading('Pending, 8:00 AM · Morning · 1 tablet')).toBeTruthy();
    expect(row('Morning').status).toBe('pending');
  });

  it('says all done, and when to come back', async () => {
    mockDb.doses = [
      dose('Morning', 'rin', '2030-01-01T08:00:00Z'),
      dose('Again', 'rin', '2030-01-02T08:00:00Z'),
    ];
    await today();

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(await screen.findByRole('header', { name: 'All done' })).toBeTruthy();
    expect(screen.getByText('See you tomorrow at 8:00 AM')).toBeTruthy();
    expect(screen.getByText('Undo Morning')).toBeTruthy();
  });

  it('skips from the Not now sheet, and says all recorded', async () => {
    mockDb.doses = [dose('Morning', 'rin', '2030-01-01T09:00:00Z')];
    await today();

    await press('Not now');
    expect(screen.getByRole('header', { name: 'Morning, not now?' })).toBeTruthy();
    expect(mockDb.calls).toEqual([]);
    await pressLabel('Mark Morning at 9:00 AM as skipped');

    expect(await screen.findByRole('header', { name: 'All recorded' })).toBeTruthy();
    expect(row('Morning').status).toBe('skipped');
  });

  it('can be reminded again in 10 minutes, once it is due', async () => {
    mockDb.doses = [dose('Morning', 'rin', '2030-01-01T09:00:00Z')];
    await today();

    await press('Not now');
    await fireEvent.press(await screen.findByText('Remind me in 10 minutes'));
    await act(async () => {});

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalled();
    expect(mockDb.calls).toEqual([]);
  });

  it('does not offer that before the dose is due', async () => {
    mockDb.doses = [dose('Morning', 'rin', '2030-01-01T09:30:00Z')];
    await today();

    await press('Not now');
    await act(async () => {});

    expect(screen.queryByText('Remind me in 10 minutes')).toBeNull();
    expect(screen.getByLabelText('Mark Morning at 9:30 AM as skipped')).toBeTruthy();
  });

  it('keeps an unsent mark in the middle, with Send now and Undo', async () => {
    await today();
    mockDb.offline = true;

    await pressLabel('Mark Morning at 8:00 AM as taken');

    expect(
      await find("Not sent yet. MedApp will record it as taken when you're back online."),
    ).toBeTruthy();
    expect(screen.getByLabelText('Send now for Morning at 8:00 AM')).toBeTruthy();
    await pressLabel('Undo unsent Taken for Morning at 8:00 AM');
    expect(await screen.findByLabelText('Mark Morning at 8:00 AM as taken')).toBeTruthy();
  });

  it('keeps the refusal in view after the screen has moved on', async () => {
    await today();
    Object.assign(row('Morning'), takenBy('ari', '2030-01-01T08:59:00Z'));

    await press('Not now');
    await pressLabel('Mark Morning at 8:00 AM as skipped');

    expect(await find('Not saved: this dose was already changed.')).toBeTruthy();
    expect(await findHeading('Pending, 9:45 AM · Noon · 1 tablet')).toBeTruthy();
  });

  it('opens the day sheet from the count under the sun path', async () => {
    const router = await today();

    await pressLabel('0 of 2 doses taken today');

    expect(await screen.findByRole('header', { name: 'Your day' })).toBeTruthy();
    expect(router.getPathname()).toBe('/day/rin');
  });
});

describe("another person's screen", () => {
  async function theirs() {
    const router = await open('/member/ari?groupId=fern');
    await find("Ari's day");
    await act(async () => {});
    return router;
  }

  it('asks by name before marking, from the middle of their day', async () => {
    mockDb.doses = [dose('Evening', 'ari', '2030-01-01T09:30:00Z')];
    await theirs();

    await pressLabel("Mark Ari's Evening at 3:00 PM as taken");

    expect(screen.getByText("Mark Ari's 3:00 PM Evening (1 tablet) as taken?")).toBeTruthy();
    expect(mockDb.calls).toEqual([]);
    await press('Mark taken');
    await act(async () => {});
    expect(row('Evening').status).toBe('taken');
  });

  it('asks in the same way before a skip, from their full day', async () => {
    mockDb.doses = [dose('Evening', 'ari', '2030-01-01T09:30:00Z')];
    const router = await theirs();

    await press('0 of 1 taken today');
    expect(router.getPathname()).toBe('/day/ari');
    await pressLabel("Mark Ari's Evening at 3:00 PM as skipped");

    expect(screen.getByText("Mark Ari's 3:00 PM Evening (1 tablet) as skipped?")).toBeTruthy();
    expect(mockDb.calls).toEqual([]);
  });

  it('offers to mark it for them, by name, or to remind them', async () => {
    mockDb.doses = [dose('Evening', 'ari', '2030-01-01T06:30:00Z', { status: 'missed' })];
    const router = await theirs();

    expect(screen.getByText('Mark taken for Ari')).toBeTruthy();
    expect(screen.getByText('Remind Ari')).toBeTruthy();
    await pressLabel('Nudge Ari about Evening at 12:00 PM');

    expect(router.getPathname()).toBe('/dose/Evening/nudge');
  });
});

it('offers to set up reminders where the sun path goes, until it is answered', async () => {
  mockDb.doses = [dose('Noon', 'rin', '2030-01-01T09:30:00Z')];
  await today();

  expect(await find('Get reminded on this phone when your medicines are due.')).toBeTruthy();
  expect(screen.queryByLabelText('0 of 1 doses taken today')).toBeNull();
  await press('Later');

  expect(screen.getByLabelText('0 of 1 doses taken today')).toBeTruthy();
});
