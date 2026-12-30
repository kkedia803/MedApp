import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { strings } from '@/i18n';
import { formatTime, toTime } from '@/features/medicines/date-time';

import { identifierFor, type Planned, type Presented } from './plan';
import type { AlertKind } from './stock-alerts';
import type { NotificationKind, ReminderData } from './types';

// The only file that schedules or shows notifications.

export const TAKEN_ACTION = 'taken';
export const SNOOZE_ACTION = 'snooze';

const CHANNEL = 'dose-reminders';
const QUIET_CHANNEL = 'reminder-updates';
const STOCK_CHANNEL = 'stock-alerts';
// Category ids must not contain ":" or "-".
const CATEGORY = 'dose_reminder';
const CATEGORY_NO_SNOOZE = 'dose_reminder_final';

const background = { opensAppToForeground: false };

export const formatReminderTime = (at: number) => formatTime(toTime(new Date(at)));

/** Without this, a notification that fires while the app is open is not shown. */
export function showWhileOpen(): void {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const kind = notification.request.content.data?.kind;
      // A silent push from the server: there is nothing to show.
      const visible = kind !== 'resync';
      return {
        shouldShowBanner: visible,
        shouldShowList: visible,
        shouldPlaySound: kind === 'reminder',
        shouldSetBadge: false,
      };
    },
  });
}

/** Channels and action buttons. Safe to repeat; Android keeps the user's channel settings. */
export async function setUpNotifications(): Promise<void> {
  const lockscreenVisibility = AndroidNotificationVisibility.PRIVATE;
  const words = strings().notifications;
  const takenAction = { identifier: TAKEN_ACTION, buttonTitle: words.taken, options: background };
  const snoozeAction = { identifier: SNOOZE_ACTION, buttonTitle: words.snooze, options: background };
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: words.reminderChannel,
    importance: AndroidImportance.HIGH,
    lockscreenVisibility,
  });
  await Notifications.setNotificationChannelAsync(QUIET_CHANNEL, {
    name: words.quietChannel,
    importance: AndroidImportance.LOW,
    lockscreenVisibility,
  });
  await Notifications.setNotificationChannelAsync(STOCK_CHANNEL, {
    name: words.stockChannel,
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility,
  });
  await Notifications.setNotificationCategoryAsync(CATEGORY, [takenAction, snoozeAction]);
  await Notifications.setNotificationCategoryAsync(CATEGORY_NO_SNOOZE, [takenAction]);
}

function content(
  kind: NotificationKind,
  data: ReminderData,
  body: string,
  category?: string,
): Notifications.NotificationContentInput {
  return {
    title: strings().notifications.title,
    body,
    data: { ...data, kind },
    categoryIdentifier: category,
    // Stays until something is done with it, or it is swiped away.
    autoDismiss: kind !== 'reminder',
  };
}

const reminderBody = (data: ReminderData) =>
  strings().notifications.body(data.medicine, formatReminderTime(data.scheduledAt));

export async function scheduleReminder(
  data: ReminderData,
  fireAt: number,
  canSnooze: boolean,
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: identifierFor(data.doseId),
    content: content('reminder', data, reminderBody(data), canSnooze ? CATEGORY : CATEGORY_NO_SNOOZE),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireAt,
      channelId: CHANNEL,
    },
  });
}

/** Shows the reminder at once. */
export async function presentReminder(data: ReminderData, canSnooze: boolean): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: identifierFor(data.doseId),
    content: content('reminder', data, reminderBody(data), canSnooze ? CATEGORY : CATEGORY_NO_SNOOZE),
    trigger: { channelId: CHANNEL },
  });
}

export const reminderFor = (planned: Planned, userId: string): ReminderData => ({
  doseId: planned.dose.id,
  userId,
  revision: planned.dose.revision,
  scheduledAt: planned.dose.scheduledAt,
  medicine: planned.dose.medicine,
});

/** Replaces the dose's notification, quietly and at once. */
export async function showNow(
  kind: 'snoozed' | 'notice',
  data: ReminderData,
  message: string,
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: identifierFor(data.doseId),
    content: content(kind, data, message),
    trigger: { channelId: QUIET_CHANNEL },
  });
}

/** Shows the reminder again with only Taken, when it can no longer be snoozed. */
export async function showWithoutSnooze(data: ReminderData): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: identifierFor(data.doseId),
    content: content(
      'reminder',
      data,
      `${reminderBody(data)} ${strings().notifications.noMoreSnooze}`,
      CATEGORY_NO_SNOOZE,
    ),
    trigger: { channelId: QUIET_CHANNEL },
  });
}

/** A low-stock or expiry alert, at `fireAt` or at once. It names no medicine and no person. */
export async function scheduleStockAlert(
  kind: AlertKind,
  identifier: string,
  groupId: string | null,
  fireAt?: number,
): Promise<void> {
  const words = strings().notifications;
  const text =
    kind === 'low'
      ? { title: words.lowTitle, body: words.lowBody }
      : { title: words.expiryTitle, body: words.expiryBody };
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { ...text, data: { kind: 'stock', groupId } },
    trigger:
      fireAt === undefined
        ? { channelId: STOCK_CHANNEL }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: fireAt,
            channelId: STOCK_CHANNEL,
          },
  });
}

/** Whether Android will show a notification from this app. */
export const areAllowed = async () => (await Notifications.getPermissionsAsync()).granted;

/** The waiting low-stock and expiry alerts, and the group each one opens. */
export async function scheduledStockAlerts(): Promise<
  { identifier: string; groupId: string | null }[]
> {
  const requests = await Notifications.getAllScheduledNotificationsAsync();
  return requests.flatMap(({ identifier, content }) => {
    const data = content?.data as { kind?: unknown; groupId?: unknown } | null | undefined;
    return data?.kind === 'stock'
      ? [{ identifier, groupId: typeof data.groupId === 'string' ? data.groupId : null }]
      : [];
  });
}

export async function scheduledIdentifiers(): Promise<string[]> {
  const requests = await Notifications.getAllScheduledNotificationsAsync();
  return requests.map((request) => request.identifier);
}

export async function presentedNotifications(): Promise<Presented[]> {
  const shown = await Notifications.getPresentedNotificationsAsync();
  return shown.map(({ request }) => {
    const data = request.content.data as { kind?: NotificationKind; userId?: string } | null;
    return {
      identifier: request.identifier,
      kind: data?.kind ?? null,
      userId: data?.userId ?? null,
    };
  });
}

export const cancel = (identifier: string) =>
  Notifications.cancelScheduledNotificationAsync(identifier);
export const dismiss = (identifier: string) => Notifications.dismissNotificationAsync(identifier);

export async function cancelEverything(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}
