import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { closeModal } from '@/features/groups/close-modal';
import { fetchMembers, type Group, type Member } from '@/features/groups/groups-api';

import { MedicineForm } from './medicine-form';
import { storedValues } from './medicine-values';
import { fetchMedicine, type Medicine } from './medicines-api';
import { useLoad } from './use-load';
import { useModalGroup } from './use-modal-group';

const close = () => closeModal('/medicines');

export function EditMedicineScreen() {
  const { medicineId } = useLocalSearchParams<{ medicineId: string }>();
  return <Edit key={medicineId} medicineId={medicineId} />;
}

function Edit({ medicineId }: { medicineId: string }) {
  const t = useStrings();
  // Loaded once: reloading would overwrite what is being typed.
  const load = useCallback(async () => {
    const medicine = await fetchMedicine(medicineId);
    if (!medicine) return null;
    return { medicine, members: await fetchMembers(medicine.groupId) };
  }, [medicineId]);
  const { data, failed, reload } = useLoad(load);

  useEffect(() => {
    reload();
  }, [reload]);

  if (data) return <Loaded medicine={data.medicine} members={data.members} />;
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

function Loaded({ medicine, members }: { medicine: Medicine; members: Member[] }) {
  const t = useStrings();
  const { group, pending } = useModalGroup(medicine.groupId);

  if (!group || !medicine.active) {
    return (
      <ModalFrame title={t.form.editTitle} onClose={close}>
        {pending ??
          (group ? <Unavailable message={t.form.stoppedAlready} /> : <Unavailable />)}
      </ModalFrame>
    );
  }
  return <Stored group={group} medicine={medicine} members={members} />;
}

function Stored(props: { group: Group; medicine: Medicine; members: Member[] }) {
  const t = useStrings();
  const [initial] = useState(() => storedValues(props.medicine));
  return <MedicineForm title={t.form.editTitle} initial={initial} {...props} />;
}
