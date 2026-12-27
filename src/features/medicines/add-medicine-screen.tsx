import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { useAuth } from '@/features/auth/auth-provider';
import { closeModal } from '@/features/groups/close-modal';
import { fetchMembers, type Group, type Member } from '@/features/groups/groups-api';

import { todayIn } from './date-time';
import { MedicineForm } from './medicine-form';
import { newValues } from './medicine-values';
import { useLoad } from './use-load';
import { useModalGroup } from './use-modal-group';

const close = () => closeModal('/medicines');

export function AddMedicineScreen() {
  const t = useStrings();
  const { groupId, memberId } = useLocalSearchParams<{ groupId?: string; memberId?: string }>();
  const { group, pending } = useModalGroup(groupId);

  if (!group) {
    return (
      <ModalFrame title={t.medicines.add} onClose={close}>
        {pending ?? <Message>{t.form.createToAdd}</Message>}
      </ModalFrame>
    );
  }
  return <Add key={group.id} group={group} memberId={memberId} />;
}

function Add({ group, memberId }: { group: Group; memberId?: string }) {
  const t = useStrings();
  const load = useCallback(() => fetchMembers(group.id), [group.id]);
  const { data: members, failed, reload } = useLoad(load);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!members) {
    return (
      <ModalFrame title={t.medicines.add} onClose={close}>
        {failed ? (
          <>
            <Message tone="error">{t.form.loadMembersFailed}</Message>
            <Button label={t.common.tryAgain} onPress={reload} />
          </>
        ) : (
          <Message>{t.form.loadingMembers}</Message>
        )}
      </ModalFrame>
    );
  }
  return <NewMedicine group={group} members={members} memberId={memberId} />;
}

type NewProps = { group: Group; members: Member[]; memberId?: string };

function NewMedicine({ group, members, memberId }: NewProps) {
  const t = useStrings();
  const { profile } = useAuth();
  // Fixed when the form opens: the member in context, otherwise yourself.
  const [initial] = useState(() => {
    const owner =
      members.find((member) => member.userId === memberId) ??
      members.find((member) => member.userId === profile?.id) ??
      members[0];
    return newValues(owner?.userId ?? '', todayIn(owner?.timezone ?? profile?.timezone ?? 'UTC'));
  });

  return <MedicineForm title={t.medicines.add} group={group} members={members} initial={initial} />;
}
