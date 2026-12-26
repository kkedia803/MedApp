import { type ReactNode, useState } from 'react';

import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';

import { type Group, leaveGroup } from './groups-api';

type LeaveProps = {
  group: Group;
  onlyMember: boolean;
  onLeft: () => void;
  /** The control that starts leaving, when it should not be a button. */
  trigger?: (open: () => void) => ReactNode;
};

export function LeaveGroup({ group, onlyMember, onLeft, trigger }: LeaveProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function leave() {
    setBusy(true);
    setFailed(false);
    try {
      await leaveGroup(group.id);
    } catch (error) {
      // 42501: already not a member, so just catch up.
      if ((error as { code?: string }).code !== '42501') {
        setFailed(true);
        setBusy(false);
        return;
      }
    }
    onLeft();
  }

  if (!open) {
    if (trigger) return trigger(() => setOpen(true));
    return <Button label={`Leave ${group.name}`} variant="destructive" onPress={() => setOpen(true)} />;
  }

  const lost = 'This deletes your medicines and doses in this group, and your invite codes stop working.';
  return (
    <ConfirmAction
      title={`Leave ${group.name}?`}
      accent={`${group.name}?`}
      message={
        onlyMember
          ? `Leave ${group.name}? ${lost} You're the only member, so the group will be deleted.`
          : `Leave ${group.name}? ${lost}`
      }
      cancelLabel="Stay"
      confirmLabel="Leave group"
      busyLabel="Leaving…"
      busy={busy}
      error={failed ? "Couldn't leave the group. Try again." : undefined}
      onCancel={() => {
        setOpen(false);
        setFailed(false);
      }}
      onConfirm={leave}
    />
  );
}
