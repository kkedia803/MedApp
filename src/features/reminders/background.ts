import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { handleResponse, syncReminders } from './engine';
import { showWhileOpen } from './notifications';

// Imported by index.ts before the router: Android starts the JavaScript without
// any screen to handle a tap while the app is closed, so this must not depend on React.

const ACTION_TASK = 'medapp-reminder-action';
const REFRESH_TASK = 'medapp-reminder-refresh';
/** Minutes. Sends taps made offline and picks up changes others made. */
const REFRESH_MINUTES = 15;

async function onResponse(response: unknown) {
  try {
    await handleResponse(response);
    await syncReminders();
  } catch (error) {
    // Nothing to show it on; the next sync tries again.
    console.warn('Reminder action failed', error);
  }
}

// A tap while the app is closed or in the background, and every push that arrives.
// A push is not a tap, so it only syncs: that is how a silent `resync` works.
TaskManager.defineTask(ACTION_TASK, async ({ data }) => {
  await onResponse(data);
});

TaskManager.defineTask(REFRESH_TASK, async () => {
  try {
    await syncReminders();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

showWhileOpen();
// A tap while the app is open. The same tap may also reach the task above.
Notifications.addNotificationResponseReceivedListener(onResponse);

/** Asks Android to run the tasks. Remembered across restarts. */
export async function registerReminderTasks(): Promise<void> {
  await Notifications.registerTaskAsync(ACTION_TASK);
  await BackgroundTask.registerTaskAsync(REFRESH_TASK, { minimumInterval: REFRESH_MINUTES });
}
