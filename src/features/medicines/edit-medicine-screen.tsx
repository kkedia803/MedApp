import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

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

const TITLE = 'Edit medicine';
const close = () => closeModal('/medicines');

export function EditMedicineScreen() {
  const { medicineId } = useLocalSearchParams<{ medicineId: string }>();
  return <Edit key={medicineId} medicineId={medicineId} />;
}

function Edit({ medicineId }: { medicineId: string }) {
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
    <ModalFrame title={TITLE} onClose={close}>
      {data === null ? (
        <Unavailable />
      ) : failed ? (
        <>
          <Message tone="error">{"Couldn't load this medicine."}</Message>
          <Button label="Try again" onPress={reload} />
        </>
      ) : (
        <Message>Loading medicine…</Message>
      )}
    </ModalFrame>
  );
}

function Unavailable({ message = 'This medicine is no longer available.' }) {
  return (
    <>
      <Message>{message}</Message>
      <Button label="Back to medicines" onPress={close} />
    </>
  );
}

function Loaded({ medicine, members }: { medicine: Medicine; members: Member[] }) {
  const { group, pending } = useModalGroup(medicine.groupId);

  if (!group || !medicine.active) {
    return (
      <ModalFrame title={TITLE} onClose={close}>
        {pending ??
          (group ? <Unavailable message="This medicine has been stopped." /> : <Unavailable />)}
      </ModalFrame>
    );
  }
  return <Stored group={group} medicine={medicine} members={members} />;
}

function Stored(props: { group: Group; medicine: Medicine; members: Member[] }) {
  const [initial] = useState(() => storedValues(props.medicine));
  return <MedicineForm title={TITLE} initial={initial} {...props} />;
}
