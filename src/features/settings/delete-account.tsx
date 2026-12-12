import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';

import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';
import { useAuth } from '@/features/auth/auth-provider';
import { activeGroupKey } from '@/features/groups/groups-provider';
import { forgetReminders } from '@/features/reminders/engine';

import { deleteAccount } from './account-api';

const WARNING =
  "Delete your account and its data? This permanently deletes your profile, your medicines and your dose history, and you leave all your groups. A group with no one else in it is deleted. Medicines and dose records you added for others stay, without your name. This can't be undone.";

export function DeleteAccount({ userId }: { userId: string }) {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setBusy(true);
    setFailed(false);
    try {
      await deleteAccount();
    } catch {
      setFailed(true);
      setBusy(false);
      return;
    }
    // The account is gone: what follows only tidies this phone, and must all be tried.
    await forgetReminders(userId).catch(() => {});
    await AsyncStorage.removeItem(activeGroupKey(userId)).catch(() => {});
    // Forgets the session on this phone even if the server cannot be told.
    await signOut().catch(() => {});
  }

  if (!open) {
    return <Button label="Delete account" variant="secondary" onPress={() => setOpen(true)} />;
  }

  return (
    <ConfirmAction
      message={WARNING}
      cancelLabel="Keep account"
      confirmLabel="Delete my account"
      busyLabel="Deleting…"
      busy={busy}
      error={failed ? "Couldn't delete your account. Check your connection and try again." : undefined}
      onCancel={() => {
        setOpen(false);
        setFailed(false);
      }}
      onConfirm={remove}
    />
  );
}
