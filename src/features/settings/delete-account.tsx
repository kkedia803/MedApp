import { type ReactNode, useState } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';
import { useAuth } from '@/features/auth/auth-provider';
import { clearDeletionMarker, confirmDeletion, markDeletion } from '@/features/auth/deletion-marker';

import { accountExists, deleteAccount } from './account-api';
import { forgetAccount } from './forget-account';

export function DeleteAccount({
  userId,
  trigger,
}: {
  userId: string;
  /** The control that starts deleting, when it should not be a button. */
  trigger?: (open: () => void) => ReactNode;
}) {
  const { signOut } = useAuth();
  const t = useStrings();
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
    return <Button label={t.settings.deleteAccount} variant="destructive" onPress={() => setOpen(true)} />;
  }

  return (
    <ConfirmAction
      title={t.settings.deleteTitle}
      accent={t.settings.deleteAccent}
      message={t.settings.deleteWarning}
      cancelLabel={t.settings.keepAccount}
      confirmLabel={t.settings.deleteMine}
      busyLabel={t.settings.deleting}
      busy={busy}
      error={failed ? t.settings.deleteFailed : undefined}
      onCancel={() => {
        setOpen(false);
        setFailed(false);
      }}
      onConfirm={remove}
    />
  );
}
