import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { fetchAlertMedicines } from '@/features/medicines/medicines-api';
import { setLanguage, strings } from '@/i18n';

import { currentUser, fetchDoseState, fetchReminderDoses, setDoseStatus } from '../dose-api';
import {
  cancelQueuedMark,
  clearReminders,
  forgetReminders,
  handleResponse,
  markDose,
  rewriteWaitingAlerts,
  setReminders,
  syncReminders,
  undoDose,
  canSnoozeDose,
  snoozeDose,
} from '../engine';
import { readSnapshot } from '@/features/widget/store';
import { en } from '@/i18n/en';
import { onDosesChanged } from '../events';
import { showWhileOpen } from '../notifications';
import { identifierFor } from '../plan';
import { areRemindersOff, queuedFor, readQueue, readSnoozes, writeQueue } from '../store';
import type { ReminderData, ReminderDose } from '../types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/medicines/medicines-api', () => ({
  fetchAlertMedicines: jest.fn(async () => []),
}));
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(async () => ({ editors: [], editable: ['ari'] })),
}));
jest.mock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));
jest.mock('../dose-api', () => ({
  currentUser: jest.fn(),
  fetchDoseState: jest.fn(),
  fetchReminderDoses: jest.fn(),
  setDoseStatus: jest.fn(),
}));

const MINUTE = 60_000;
const start = new Date(2030, 0, 1, 8, 0).getTime();

type Request = Parameters<typeof Notifications.scheduleNotificationAsync>[0];
// Stands in for Android: what is waiting to fire and what is showing.
const scheduled = new Map<string, Request>();
const shown = new Map<string, Request>();

const data: ReminderData = {
  doseId: 'one',
  userId: 'rin',
  revision: 3,
  scheduledAt: start,
  medicine: 'Morning tablet',
};
const identifier = identifierFor('one');
const dose: ReminderDose = {
  id: 'one',
  scheduledAt: start + 60 * MINUTE,
  status: 'pending',
  revision: 0,
  medicine: 'Morning tablet',
};

const recorded = {
  result: 'recorded' as const,
  record: { status: 'taken' as const, actedBy: 'rin', actedAt: start, revision: 4 },
};

let delivery = 0;
/** A tap on a freshly delivered reminder. */
function tap(action: 'taken' | 'snooze', changes: Partial<ReminderData> = {}) {
  delivery += 1;
  const content = { data: { ...data, ...changes } };
  return { actionIdentifier: action, notification: { date: delivery, request: { content } } };
}

/** The reminder fires: it leaves the schedule and shows. */
function fire() {
  const request = scheduled.get(identifier);
  if (request) shown.set(identifier, request);
  scheduled.delete(identifier);
}

beforeEach(async () => {
  jest.useFakeTimers({ now: start });
  await AsyncStorage.clear();
  scheduled.clear();
  shown.clear();
  jest.mocked(Notifications.scheduleNotificationAsync).mockImplementation(async (request) => {
    const trigger = request.trigger as { date?: number };
    (trigger.date ? scheduled : shown).set(request.identifier!, request);
    return request.identifier!;
  });
  jest.mocked(Notifications.cancelScheduledNotificationAsync).mockImplementation(async (id) => {
    scheduled.delete(id);
  });
  jest.mocked(Notifications.dismissNotificationAsync).mockImplementation(async (id) => {
    shown.delete(id);
  });
  jest.mocked(Notifications.cancelAllScheduledNotificationsAsync).mockImplementation(async () => {
    scheduled.clear();
  });
  jest.mocked(Notifications.dismissAllNotificationsAsync).mockImplementation(async () => {
    shown.clear();
  });
  const request = (id: string, value: Request) => ({ identifier: id, content: value.content });
  jest
    .mocked(Notifications.getAllScheduledNotificationsAsync)
    .mockImplementation(async () => [...scheduled].map(([id, v]) => request(id, v)) as never);
  jest
    .mocked(Notifications.getPresentedNotificationsAsync)
    .mockImplementation(
      async () => [...shown].map(([id, v]) => ({ request: request(id, v) })) as never,
    );
  jest.mocked(currentUser).mockReset().mockResolvedValue({ kind: 'user', id: 'rin' });
  jest.mocked(fetchDoseState).mockReset().mockResolvedValue('pending');
  jest.mocked(fetchReminderDoses).mockReset().mockResolvedValue([dose]);
  jest.mocked(setDoseStatus).mockReset().mockResolvedValue(recorded);
});

afterEach(() => jest.useRealTimers());

const body = () => shown.get(identifier)?.content.body;

describe('Taken', () => {
  it('records the dose at the revision shown, and clears the reminder', async () => {
    shown.set(identifier, { identifier, content: {}, trigger: null });

    await handleResponse(tap('taken'));

    expect(setDoseStatus).toHaveBeenCalledWith('one', 'taken', 3, start);
    expect(await readQueue()).toEqual([]);
    expect(shown.size).toBe(0);
    expect(scheduled.size).toBe(0);
  });

  it('records once when the same tap is delivered twice at the same time', async () => {
    const response = tap('taken');

    await Promise.all([handleResponse(response), handleResponse(response)]);

    expect(setDoseStatus).toHaveBeenCalledTimes(1);
  });

  it('queues the tap while offline and sends it once later', async () => {
    jest.mocked(setDoseStatus).mockResolvedValue({ result: 'retry' });

    await handleResponse(tap('taken'));

    expect(await readQueue()).toEqual([
      { doseId: 'one', userId: 'rin', revision: 3, status: 'taken', tappedAt: start },
    ]);
    expect(body()).toBe(en.notifications.offline);

    jest.mocked(setDoseStatus).mockResolvedValue(recorded);
    await syncReminders();
    await syncReminders();

    expect(jest.mocked(setDoseStatus).mock.calls).toEqual([
      ['one', 'taken', 3, start],
      ['one', 'taken', 3, start],
    ]);
    expect(await readQueue()).toEqual([]);
    expect(shown.size).toBe(0);
  });

  it('does not remind again about a queued dose', async () => {
    jest.mocked(setDoseStatus).mockResolvedValue({ result: 'retry' });
    await handleResponse(tap('taken'));

    await syncReminders();

    expect(scheduled.size).toBe(0);
    expect(body()).toBe(en.notifications.offline);
  });

  it('keeps the tap when who is signed in cannot be told', async () => {
    jest.mocked(currentUser).mockResolvedValue({ kind: 'unknown' });

    await handleResponse(tap('taken'));

    expect(setDoseStatus).not.toHaveBeenCalled();
    expect(await readQueue()).toHaveLength(1);
    expect(body()).toBe(en.notifications.offline);
  });

  it.each([
    ['someone else', 'ari'],
    ['a former member', null],
  ])('says when %s had already recorded it', async (_name, actedBy) => {
    jest.mocked(setDoseStatus).mockResolvedValue({
      result: 'recorded',
      record: { ...recorded.record, actedBy, actedAt: start - 5 * MINUTE },
    });

    await handleResponse(tap('taken'));

    expect(body()).toBe('Already recorded at 07:55.');
    expect(await readQueue()).toEqual([]);
  });

  it('sends a queued mark with the time it was tapped', async () => {
    jest.mocked(setDoseStatus).mockResolvedValue({ result: 'retry' });
    await handleResponse(tap('taken'));
    jest.mocked(setDoseStatus).mockClear().mockResolvedValue(recorded);
    jest.setSystemTime(start + 20 * MINUTE);

    await syncReminders();

    expect(setDoseStatus).toHaveBeenCalledWith('one', 'taken', 3, start);
  });

  it.each(['rin', 'ari'])(
    "says so when %s's mark is over 7 days old and is dropped",
    async (userId) => {
      const tappedAt = start - 7 * 24 * 60 * MINUTE - 1;
      await writeQueue([{ doseId: 'one', userId, revision: 0, status: 'taken', tappedAt }]);
      jest.mocked(fetchReminderDoses).mockResolvedValue([]);

      await syncReminders();

      expect(setDoseStatus).not.toHaveBeenCalled();
      expect(await readQueue()).toEqual([]);
      expect(body()).toBe(en.notifications.stale);
    },
  );

  it.each([
    ['changed', 'changed or already recorded'],
    ['gone', 'no longer scheduled'],
    ['too-early', 'too early'],
    ['view-only', 'you can view this dose but not change it'],
  ] as const)('says so and stops retrying when the server answers %s', async (result, words) => {
    jest.mocked(setDoseStatus).mockResolvedValue({ result });

    await handleResponse(tap('taken'));
    await syncReminders();

    expect(setDoseStatus).toHaveBeenCalledTimes(1);
    expect(await readQueue()).toEqual([]);
    expect(body()).toContain(words);
  });

  it.each([
    ['someone else', { kind: 'user', id: 'ari' }],
    ['nobody', { kind: 'signed-out' }],
  ] as const)('ignores a reminder when %s is signed in', async (_name, user) => {
    jest.mocked(currentUser).mockResolvedValue(user);

    await handleResponse(tap('taken'));

    expect(setDoseStatus).not.toHaveBeenCalled();
    expect(await readQueue()).toEqual([]);
  });

  it("does not send another person's queued tap", async () => {
    jest.mocked(setDoseStatus).mockResolvedValue({ result: 'retry' });
    await handleResponse(tap('taken'));
    jest.mocked(setDoseStatus).mockClear();
    jest.mocked(currentUser).mockResolvedValue({ kind: 'user', id: 'ari' });
    jest.mocked(fetchReminderDoses).mockResolvedValue([]);

    await syncReminders();

    expect(setDoseStatus).not.toHaveBeenCalled();
    expect(await readQueue()).toHaveLength(1);
  });
});

describe('snoozing from the app', () => {
  const seen = { id: 'one', revision: 3, scheduledAt: start, medicine: 'Morning tablet' };

  it('moves the reminder by 10 minutes, under the same limits as the notification', async () => {
    jest.setSystemTime(start);

    expect(await snoozeDose(seen, 'rin')).toBe(start + 10 * MINUTE);
    expect(scheduled.get(identifier)?.trigger).toMatchObject({ date: start + 10 * MINUTE });
    // Already waiting for its repeat.
    expect(await canSnoozeDose(seen, 'rin')).toBe(false);

    jest.setSystemTime(start + 10 * MINUTE);
    expect(await snoozeDose(seen, 'rin')).toBe(start + 20 * MINUTE);
    jest.setSystemTime(start + 20 * MINUTE);
    expect(await snoozeDose(seen, 'rin')).toBeNull();
  });

  it('is not offered before the dose is due, past the missed cutoff, or without reminders', async () => {
    jest.setSystemTime(start - MINUTE);
    expect(await canSnoozeDose(seen, 'rin')).toBe(false);
    jest.setSystemTime(start + 21 * MINUTE);
    expect(await canSnoozeDose(seen, 'rin')).toBe(false);

    jest.setSystemTime(start);
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    expect(await canSnoozeDose(seen, 'rin')).toBe(false);
    await setReminders('rin', false);
    expect(await canSnoozeDose(seen, 'rin')).toBe(false);
    expect(await snoozeDose(seen, 'rin')).toBeNull();
    expect(scheduled.size).toBe(0);
  });
});

describe('Snooze', () => {
  it('repeats in 10 minutes, twice at most', async () => {
    await handleResponse(tap('snooze'));

    expect(scheduled.get(identifier)?.trigger).toMatchObject({ date: start + 10 * MINUTE });
    expect(body()).toBe('Reminder moved to 08:10.');

    jest.setSystemTime(start + 10 * MINUTE);
    fire();
    await handleResponse(tap('snooze'));

    expect(scheduled.get(identifier)?.trigger).toMatchObject({ date: start + 20 * MINUTE });
    expect(scheduled.get(identifier)?.content.categoryIdentifier).toBe('dose_reminder_final');

    jest.setSystemTime(start + 20 * MINUTE);
    fire();
    await handleResponse(tap('snooze'));

    expect(scheduled.size).toBe(0);
    expect(body()).toContain('Snooze is no longer available');
  });

  it('counts one tap delivered twice once', async () => {
    const response = tap('snooze');
    await handleResponse(response);

    jest.setSystemTime(start + 15 * MINUTE);
    await handleResponse(response);

    expect((await readSnoozes()).one.count).toBe(1);
  });

  it('is refused when it would reach 30 minutes after the dose was due', async () => {
    jest.setSystemTime(start + 21 * MINUTE);

    await handleResponse(tap('snooze'));

    expect(scheduled.size).toBe(0);
    expect(shown.get(identifier)?.content.categoryIdentifier).toBe('dose_reminder_final');
  });

  it('works offline', async () => {
    jest.mocked(currentUser).mockResolvedValue({ kind: 'unknown' });
    jest.mocked(fetchDoseState).mockResolvedValue('unknown');

    await handleResponse(tap('snooze'));

    expect(scheduled.size).toBe(1);
  });

  it('is withdrawn when the dose turns out to be recorded', async () => {
    jest.mocked(fetchDoseState).mockResolvedValue('recorded');

    await handleResponse(tap('snooze'));

    expect(scheduled.size).toBe(0);
    expect(await readSnoozes()).toEqual({});
    expect(body()).toBe('This dose was already recorded.');
  });

  it('survives a sync, and is cancelled once the dose is recorded', async () => {
    await handleResponse(tap('snooze'));
    jest.mocked(fetchReminderDoses).mockResolvedValue([{ ...dose, scheduledAt: start }]);

    await syncReminders();

    expect(scheduled.get(identifier)?.trigger).toMatchObject({ date: start + 10 * MINUTE });

    jest.mocked(fetchReminderDoses).mockResolvedValue([]);
    await syncReminders();

    expect(scheduled.size).toBe(0);
    expect(shown.size).toBe(0);
    expect(await readSnoozes()).toEqual({});
  });
});

describe('marking from a screen', () => {
  const seen = { id: 'one', revision: 0, scheduledAt: dose.scheduledAt, medicine: 'Morning tablet' };
  const offline = () => jest.mocked(setDoseStatus).mockResolvedValue({ result: 'retry' });

  it('records at the revision seen, and cancels the reminder', async () => {
    await syncReminders();

    expect(await markDose(seen, 'skipped', 'rin')).toEqual(recorded);

    expect(setDoseStatus).toHaveBeenCalledWith('one', 'skipped', 0);
    expect(scheduled.size).toBe(0);
    expect(await readQueue()).toEqual([]);
  });

  it('queues offline, stays quiet, and sends the same status later', async () => {
    await syncReminders();
    offline();

    expect(await markDose(seen, 'skipped', 'rin')).toEqual({ result: 'queued' });
    await syncReminders();

    expect(scheduled.size).toBe(0);
    expect(await queuedFor('rin')).toEqual(new Map([['one', 'skipped']]));
    expect(await queuedFor('ari')).toEqual(new Map());

    const changed = jest.fn();
    const stop = onDosesChanged(changed);
    jest.mocked(setDoseStatus).mockClear().mockResolvedValue(recorded);
    await syncReminders();
    stop();

    expect(setDoseStatus).toHaveBeenCalledWith('one', 'skipped', 0, start);
    expect(await readQueue()).toEqual([]);
    expect(changed).toHaveBeenCalled();
  });

  it('keeps only the latest choice for a dose', async () => {
    offline();

    await markDose(seen, 'taken', 'rin');
    await markDose(seen, 'skipped', 'rin');

    expect((await readQueue()).map((item) => item.status)).toEqual(['skipped']);
  });

  it('queues without calling when who is signed in cannot be told', async () => {
    jest.mocked(currentUser).mockResolvedValue({ kind: 'unknown' });

    expect(await markDose(seen, 'taken', 'rin')).toEqual({ result: 'queued' });
    expect(setDoseStatus).not.toHaveBeenCalled();
  });

  it.each(['changed', 'gone', 'too-early', 'view-only'] as const)(
    'leaves the reminder and queues nothing when the server answers %s',
    async (result) => {
      await syncReminders();
      jest.mocked(setDoseStatus).mockResolvedValue({ result });

      expect(await markDose(seen, 'taken', 'rin')).toEqual({ result });

      expect(scheduled.size).toBe(1);
      expect(await readQueue()).toEqual([]);
    },
  );

  it('does nothing for another account', async () => {
    expect(await markDose(seen, 'taken', 'ari')).toEqual({ result: 'failed' });
    expect(setDoseStatus).not.toHaveBeenCalled();
    expect(await readQueue()).toEqual([]);
  });

  it('undoes, and the next sync brings the reminder back at the new revision', async () => {
    await syncReminders();
    await markDose(seen, 'taken', 'rin');

    await undoDose('one', 4);
    jest.mocked(fetchReminderDoses).mockResolvedValue([{ ...dose, revision: 5 }]);
    await syncReminders();

    expect(setDoseStatus).toHaveBeenLastCalledWith('one', 'pending', 4);
    expect(scheduled.get(identifier)?.content.data).toMatchObject({ revision: 5 });
  });

  it('never queues an undo', async () => {
    offline();

    expect(await undoDose('one', 4)).toEqual({ result: 'failed' });
    expect(await readQueue()).toEqual([]);
  });

  it('drops a queued mark that an undo supersedes', async () => {
    await writeQueue([
      { doseId: 'one', userId: 'rin', revision: 0, status: 'taken', tappedAt: start },
    ]);

    await undoDose('one', 1);

    expect(await readQueue()).toEqual([]);
  });

  it('withdraws an unsent mark and restores the reminder without a connection', async () => {
    await syncReminders();
    offline();
    await markDose(seen, 'taken', 'rin');

    await cancelQueuedMark(seen, 'rin');

    expect(await readQueue()).toEqual([]);
    expect(scheduled.get(identifier)?.trigger).toMatchObject({ date: dose.scheduledAt });
  });

  it.each([
    [0, 'dose_reminder'],
    [25, 'dose_reminder_final'],
  ])(
    'shows the reminder again at once when withdrawn %i minutes after it was due',
    async (minutes, category) => {
      offline();
      await markDose(seen, 'taken', 'rin');
      jest.setSystemTime(seen.scheduledAt + minutes * MINUTE);

      await cancelQueuedMark(seen, 'rin');

      expect(scheduled.size).toBe(0);
      expect(shown.get(identifier)?.content.categoryIdentifier).toBe(category);
      expect(body()).toBe('Morning tablet · 09:00.');
    },
  );

  it('does not bring back a reminder 30 minutes after the dose was due', async () => {
    offline();
    await markDose(seen, 'taken', 'rin');
    jest.setSystemTime(seen.scheduledAt + 30 * MINUTE);

    await cancelQueuedMark(seen, 'rin');

    expect(shown.size + scheduled.size).toBe(0);
  });

  it("sets no reminder when withdrawing a mark on someone else's dose", async () => {
    offline();
    await markDose(seen, 'taken', 'rin');

    await cancelQueuedMark(seen, null);

    expect(await readQueue()).toEqual([]);
    expect(scheduled.size).toBe(0);
  });
});

describe('syncReminders', () => {
  it('schedules with private visibility and both actions', async () => {
    expect(await syncReminders()).toEqual({ upcoming: true });

    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'dose-reminders',
      expect.objectContaining({ lockscreenVisibility: 2 }),
    );
    expect(Notifications.setNotificationCategoryAsync).toHaveBeenCalledWith('dose_reminder', [
      expect.objectContaining({ buttonTitle: 'Taken', options: { opensAppToForeground: false } }),
      expect.objectContaining({
        buttonTitle: 'Snooze 10 min',
        options: { opensAppToForeground: false },
      }),
    ]);
    expect(scheduled.get(identifier)?.content).toMatchObject({
      title: 'Medicine reminder',
      body: 'Morning tablet · 09:00.',
      categoryIdentifier: 'dose_reminder',
    });
  });

  it('replaces the reminder when a dose gets a new id', async () => {
    await syncReminders();
    jest.mocked(fetchReminderDoses).mockResolvedValue([{ ...dose, id: 'two' }]);

    await syncReminders();

    expect([...scheduled.keys()]).toEqual([identifierFor('two')]);
  });

  it('keeps existing reminders when the database cannot be read', async () => {
    await syncReminders();
    jest.mocked(fetchReminderDoses).mockRejectedValue(new Error('offline'));

    expect(await syncReminders()).toBeNull();
    expect(scheduled.size).toBe(1);
  });

  it('cancels everything once signed out', async () => {
    await syncReminders();
    jest.mocked(currentUser).mockResolvedValue({ kind: 'signed-out' });

    await syncReminders();

    expect(scheduled.size).toBe(0);
  });

  it('cancels everything on clear', async () => {
    await syncReminders();

    await clearReminders();

    expect(scheduled.size).toBe(0);
  });
});

describe('a push arriving while the app is open', () => {
  async function behaviour(kind: string) {
    showWhileOpen();
    const [handler] = jest.mocked(Notifications.setNotificationHandler).mock.lastCall!;
    return handler!.handleNotification({ request: { content: { data: { kind } } } } as never);
  }

  it('shows nothing for a silent resync', async () => {
    expect(await behaviour('resync')).toMatchObject({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
    });
  });

  it('shows a group alert', async () => {
    expect(await behaviour('missed')).toMatchObject({ shouldShowBanner: true });
  });
});

describe('reminders turned off', () => {
  it('takes them all away at once, and does not bring them back', async () => {
    await syncReminders();
    shown.set(identifierFor('two'), { identifier: identifierFor('two'), content: {}, trigger: null });

    await setReminders('rin', false);

    expect(scheduled.size).toBe(0);
    expect(shown.size).toBe(0);
    expect(await syncReminders()).toEqual({ upcoming: false });
    expect(scheduled.size).toBe(0);
  });

  it('leaves a group alert showing', async () => {
    shown.set('0:fcm-message', { identifier: '0:fcm-message', content: {}, trigger: null });

    await setReminders('rin', false);
    await syncReminders();

    expect([...shown.keys()]).toEqual(['0:fcm-message']);
  });

  it('still sends queued marks', async () => {
    await setReminders('rin', false);
    await writeQueue([
      { doseId: 'one', userId: 'rin', revision: 3, status: 'taken', tappedAt: start },
    ]);

    await syncReminders();

    expect(setDoseStatus).toHaveBeenCalledWith('one', 'taken', 3, start);
    expect(await readQueue()).toEqual([]);
  });

  it('does not put back the reminder of a withdrawn mark', async () => {
    await setReminders('rin', false);
    await writeQueue([
      { doseId: 'one', userId: 'rin', revision: 3, status: 'taken', tappedAt: start },
    ]);

    await cancelQueuedMark({ ...dose, id: 'one' }, 'rin');

    expect(scheduled.size).toBe(0);
  });

  it('is one person\u2019s choice, kept through sign out', async () => {
    await setReminders('ari', false);
    await clearReminders();

    await syncReminders();

    expect(scheduled.size).toBe(1);
    expect(await areRemindersOff('ari')).toBe(true);
  });

  it('come back when turned on again', async () => {
    await setReminders('rin', false);
    await setReminders('rin', true);

    await syncReminders();

    expect(scheduled.size).toBe(1);
  });

  it('forgets a deleted account\u2019s marks and choice, and cancels its reminders', async () => {
    await syncReminders();
    await setReminders('gone', false);
    const mark = { revision: 0, status: 'taken' as const, tappedAt: start };
    await writeQueue([
      { ...mark, doseId: 'a', userId: 'gone' },
      { ...mark, doseId: 'b', userId: 'ari' },
    ]);

    await forgetReminders('gone');

    expect(scheduled.size).toBe(0);
    expect(await areRemindersOff('gone')).toBe(false);
    expect((await readQueue()).map((each) => each.userId)).toEqual(['ari']);
  });
});

describe('stock and expiry alerts', () => {
  const running = {
    id: 'm', groupId: 'fern', forUserId: 'rin', addedBy: 'rin', name: 'Morning tablet',
    doseText: '1 tablet', notes: null, startDate: '2029-01-01', endDate: null, active: true,
    expiryDate: '2030-03-01', quantity: 2, photoKey: null,
    schedules: [{ id: 's', time: '08:00', days: [] }],
  };
  const stock = (from: Map<string, Request>) =>
    [...from].filter(([id]) => id.startsWith('stock-')).map(([, request]) => request.content);

  beforeEach(() => jest.mocked(fetchAlertMedicines).mockReset().mockResolvedValue([running]));

  it('come with a sync, naming no medicine, once', async () => {
    await syncReminders();

    expect(stock(shown)).toEqual([
      { title: 'Medicine running low', body: 'Open MedApp to check which one.', data: { kind: 'stock', groupId: 'fern' } },
    ]);
    expect(JSON.stringify([...stock(shown), ...stock(scheduled)])).not.toContain('Morning tablet');
    expect(stock(scheduled)).toHaveLength(3);
    shown.clear();
    await syncReminders();
    expect(stock(shown)).toEqual([]);
  });

  it('are not counted as said while notifications are not allowed', async () => {
    const permission = jest.mocked(Notifications.getPermissionsAsync);
    permission.mockResolvedValueOnce({ granted: false } as never);
    await syncReminders();
    expect(stock(shown)).toEqual([]);

    await syncReminders();

    expect(stock(shown)).toHaveLength(1);
    expect(stock(scheduled)).toHaveLength(3);
  });

  it('are written again in a new language without the server', async () => {
    await syncReminders();
    jest.mocked(fetchAlertMedicines).mockRejectedValue(new Error('offline'));
    setLanguage('hi');

    await rewriteWaitingAlerts();

    expect(stock(scheduled)).toHaveLength(3);
    expect(stock(scheduled)[0]).toMatchObject({
      title: strings().notifications.expiryTitle,
      data: { kind: 'stock', groupId: 'fern' },
    });
    setLanguage('en');
  });

  it('stop when reminders are turned off, and are planned again after', async () => {
    await syncReminders();

    await setReminders('rin', false);
    expect(stock(scheduled)).toEqual([]);
    await setReminders('rin', true);
    await syncReminders();
    expect(stock(scheduled)).toHaveLength(3);
  });

  it('keep what is there when medicines cannot be loaded', async () => {
    await syncReminders();
    jest.mocked(fetchAlertMedicines).mockRejectedValue(new Error('offline'));

    expect(await syncReminders()).toEqual({ upcoming: true });
    expect(stock(scheduled)).toHaveLength(3);
  });

  it('leave out a medicine you added for someone and may no longer edit', async () => {
    jest.mocked(fetchAlertMedicines).mockResolvedValue([{ ...running, forUserId: 'bea' }]);
    await syncReminders();
    expect(stock(shown)).toEqual([]);
    expect(stock(scheduled)).toEqual([]);

    // Ari lets you edit theirs, and it has no home group.
    jest.mocked(fetchAlertMedicines).mockResolvedValue([{ ...running, forUserId: 'ari', groupId: null }]);
    await syncReminders();
    expect(stock(shown)).toEqual([expect.objectContaining({ data: { kind: 'stock', groupId: null } })]);
  });

  it('go on sign out', async () => {
    await syncReminders();

    await clearReminders();

    expect(stock(scheduled)).toEqual([]);
    expect(await AsyncStorage.getItem('medapp.reminders.stockAlerts')).toBeNull();
  });
});

describe('the home screen widget', () => {
  const stored = async () => (await readSnapshot())?.doses.map(({ id }) => id);

  it('is given the coming doses, without names', async () => {
    await syncReminders();

    expect(await stored()).toEqual(['one']);
    expect(JSON.stringify(await readSnapshot())).not.toContain(dose.medicine);
  });

  it('is kept up to date with reminders off', async () => {
    await setReminders('rin', false);
    await syncReminders();

    expect(await stored()).toEqual(['one']);
  });

  it('loses a dose as soon as it is marked, and gets it back when withdrawn', async () => {
    await syncReminders();
    jest.mocked(setDoseStatus).mockResolvedValue({ result: 'retry' });
    const seen = { id: 'one', revision: 0, scheduledAt: dose.scheduledAt, medicine: dose.medicine };

    await markDose(seen, 'taken', 'rin');
    expect(await stored()).toEqual([]);

    await cancelQueuedMark(seen, 'rin');
    expect(await stored()).toEqual(['one']);
  });

  it('loses a dose tapped as taken on its reminder', async () => {
    await syncReminders();

    await handleResponse(tap('taken'));

    expect(await stored()).toEqual([]);
  });

  it('is emptied on sign out', async () => {
    await syncReminders();

    await clearReminders();

    expect(await readSnapshot()).toBeNull();
  });
});
