import { type ReactNode, useState } from 'react';

import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';
import { useAuth } from '@/features/auth/auth-provider';
import { clearDeletionMarker, confirmDeletion, markDeletion } from '@/features/auth/deletion-marker';

import { accountExists, deleteAccount } from './account-api';
import { forgetAccount } from './forget-account';

const WARNING =
  "Delete your account and its data? This permanently deletes your profile, your medicines and your dose history, and you leave all your groups. A group with no one else in it is deleted. Medicines and dose records you added for others stay, without your name. This can't be undone.";

export function DeleteAccount({
  userId,
  trigger,
}: {
  userId: string;
  /** The control that starts deleting, when it should not be a button. */
  trigger?: (open: () => void) => ReactNode;
}) {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setBusy(true);
    setFailed(false);
    // Before asking: the reply may be lost, or the app closed while waiting.
    await markDeletion(userId).catch(() => {});
    try {
      await deleteAccount();
    } catch (error) {
      setFailed(true);
      setBusy(false);
      // An error code is the server's answer. Without one (timeout, no network)
      // the delete may still happen, so finding the account now proves nothing.
      const answered = Boolean((error as { code?: string }).code);
      accountExists(userId)
        .then((exists) => {
          if (!exists) return confirmDeletion(userId);
          if (answered) return clearDeletionMarker(userId);
        })
        .catch(() => {});
      return;
    }
    // The account is gone: what follows only tidies this phone, and must all be tried.
    await confirmDeletion(userId).catch(() => {});
    await forgetAccount(userId);
    // Forgets the session on this phone even if the server cannot be told.
    await signOut().catch(() => {});
  }

  if (!open) {
    if (trigger) return trigger(() => setOpen(true));
    return <Button label="Delete account" variant="destructive" onPress={() => setOpen(true)} />;
  }

  return (
    <ConfirmAction
      title="Delete your account?"
      accent="account?"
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
