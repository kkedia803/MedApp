import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { closeModal } from '@/features/groups/close-modal';
import { type Circle, loadCircle, mayEdit, personIn, type Viewer } from '@/features/permissions/circle';
import { useViewer } from '@/features/permissions/use-circle';

import { MedicineForm } from './medicine-form';
import { storedValues } from './medicine-values';
import { fetchMedicine, type Medicine } from './medicines-api';
import { useLoad } from './use-load';

const close = () => closeModal('/medicines');

export function EditMedicineScreen() {
  const { medicineId } = useLocalSearchParams<{ medicineId: string }>();
  const viewer = useViewer();
  // Gone for a moment while signing out.
  if (!viewer) return null;
  return <Edit key={medicineId} viewer={viewer} medicineId={medicineId} />;
}

function Edit({ viewer, medicineId }: { viewer: Viewer; medicineId: string }) {
  const t = useStrings();
  const { id, name, timezone } = viewer;
  // Loaded once: reloading would overwrite what is being typed.
  const load = useCallback(async () => {
    const medicine = await fetchMedicine(medicineId);
    if (!medicine) return null;
    return { medicine, circle: await loadCircle({ id, name, timezone }) };
  }, [medicineId, id, name, timezone]);
  const { data, failed, reload } = useLoad(load);

  useEffect(() => {
    reload();
  }, [reload]);

  if (data) return <Loaded medicine={data.medicine} circle={data.circle} />;
  return (
    <ModalFrame title={t.form.editTitle} onClose={close}>
      {data === null ? (
        <Unavailable />
      ) : failed ? (
        <>
          <Message tone="error">{t.form.loadFailed}</Message>
          <Button label={t.common.tryAgain} onPress={reload} />
        </>
      ) : (
        <Message>{t.form.loading}</Message>
      )}
    </ModalFrame>
  );
}

function Unavailable({ message }: { message?: string }) {
  const t = useStrings();
  return (
    <>
      <Message>{message ?? t.form.unavailable}</Message>
      <Button label={t.form.backToMedicines} onPress={close} />
    </>
  );
}

function Loaded({ medicine, circle }: { medicine: Medicine; circle: Circle }) {
  const t = useStrings();
  const [initial] = useState(() => storedValues(medicine));
  const owner = personIn(circle, medicine.forUserId);
  const canEdit = mayEdit(circle, medicine.forUserId);

  if (!owner || !canEdit || !medicine.active) {
    return (
      <ModalFrame title={t.form.editTitle} onClose={close}>
        {!owner ? (
          <Unavailable />
        ) : (
          <Unavailable message={canEdit ? t.form.stoppedAlready : t.form.viewOnly(owner.name)} />
        )}
      </ModalFrame>
    );
  }
  return (
    <MedicineForm
      title={t.form.editTitle}
      circle={circle}
      choices={[owner]}
      initial={initial}
      medicine={medicine}
    />
  );
}
