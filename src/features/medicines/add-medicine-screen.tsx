import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { closeModal } from '@/features/groups/close-modal';
import { canAddFor, type Circle, loadCircle, type Viewer } from '@/features/permissions/circle';
import { useViewer } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';

import { todayIn } from './date-time';
import { MedicineForm } from './medicine-form';
import { newValues } from './medicine-values';
import { fetchMedicines, type Medicine } from './medicines-api';
import { useLoad } from './use-load';

const close = () => closeModal('/medicines');

/** Who a new medicine can be for: you, and whoever lets you edit theirs, from any group. */
const choicesIn = (circle: Circle) =>
  circle.people.filter((person) => canAddFor(circle, person.userId));

export function AddMedicineScreen() {
  const viewer = useViewer();
  const { memberId } = useLocalSearchParams<{ memberId?: string }>();
  // Gone for a moment while signing out.
  if (!viewer) return null;
  return <Add viewer={viewer} memberId={memberId} />;
}

function Add({ viewer, memberId }: { viewer: Viewer; memberId?: string }) {
  const t = useStrings();
  const { id, name, timezone } = viewer;
  const load = useCallback(async () => {
    const circle = await loadCircle({ id, name, timezone });
    // To warn of a name they already have. Failing to know it does not stop the form.
    const medicines = await fetchMedicines(choicesIn(circle).map((each) => each.userId)).catch(
      () => [],
    );
    return { circle, medicines };
  }, [id, name, timezone]);
  const { data, failed, reload } = useLoad(load);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!data) {
    return (
      <ModalFrame title={t.medicines.add} onClose={close}>
        {failed ? (
          <>
            <Message tone="error">{t.form.loadPeopleFailed}</Message>
            <Button label={t.common.tryAgain} onPress={reload} />
          </>
        ) : (
          <Message>{t.form.loadingPeople}</Message>
        )}
      </ModalFrame>
    );
  }
  return <NewMedicine {...data} memberId={memberId} />;
}

type NewProps = { circle: Circle; medicines: Medicine[]; memberId?: string };

function NewMedicine({ circle, medicines, memberId }: NewProps) {
  const t = useStrings();
  const choices = choicesIn(circle);
  // Fixed when the form opens: the person in context if you may, otherwise yourself.
  const [initial] = useState(() => {
    const owner =
      choices.find((person) => person.userId === memberId) ??
      choices.find((person) => person.userId === circle.viewerId)!;
    return newValues(owner.userId, todayIn(owner.timezone));
  });

  return (
    <MedicineForm
      title={t.medicines.add}
      circle={circle}
      choices={choices}
      others={medicines}
      initial={initial}
    />
  );
}
