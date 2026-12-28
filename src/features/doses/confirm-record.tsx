import { ConfirmAction } from '@/components/confirm-action';
import type { Member } from '@/features/groups/groups-api';
import { useStrings } from '@/i18n';

import type { DoseActions } from './dose-actions';

/** Asks, by name, before anything is recorded for someone else. */
export function ConfirmRecord({ actions, owner }: { actions: DoseActions; owner: Member }) {
  const t = useStrings();
  const { confirming, dose, time, saving } = actions;
  if (!confirming) return null;

  return (
    <ConfirmAction
      title={t.dose.recordFor(owner.name)}
      accent={owner.name}
      message={t.dose.confirm(owner.name, time, dose.medicine, dose.doseText, confirming.status)}
      cancelLabel={t.common.cancel}
      confirmLabel={t.dose.mark(confirming.status)}
      confirmVariant="primary"
      busyLabel={t.common.saving}
      busy={saving}
      onCancel={actions.cancel}
      onConfirm={actions.confirm}
    />
  );
}
