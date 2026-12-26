import { type ReactNode, useState } from 'react';

import { useStrings } from '@/i18n';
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
  const t = useStrings();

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
    return <Button label={t.group.leave(group.name)} variant="destructive" onPress={() => setOpen(true)} />;
  }

  return (
    <ConfirmAction
      title={t.group.leaveTitle(group.name)}
      accent={t.group.leaveAccent(group.name)}
      message={t.group.leaveMessage(group.name, onlyMember)}
      cancelLabel={t.group.stay}
      confirmLabel={t.group.leaveConfirm}
      busyLabel={t.group.leaving}
      busy={busy}
      error={failed ? t.group.leaveFailed : undefined}
      onCancel={() => {
        setOpen(false);
        setFailed(false);
      }}
      onConfirm={leave}
    />
  );
}
