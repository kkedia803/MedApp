// Lets screens ask for a reschedule without loading any notification code.

const listeners = new Set<() => void>();

/** Call after changing anything that changes the user's doses. */
export function requestReminderSync(): void {
  listeners.forEach((listener) => listener());
}

export function onReminderSyncRequested(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const changeListeners = new Set<() => void>();

/** A queued mark was settled, so screens showing doses are out of date. */
export function notifyDosesChanged(): void {
  changeListeners.forEach((listener) => listener());
}

export function onDosesChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}
