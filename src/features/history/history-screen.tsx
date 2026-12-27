import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { useAuth } from '@/features/auth/auth-provider';
import { closeModal } from '@/features/groups/close-modal';
import { fetchMembers, type Group } from '@/features/groups/groups-api';
import { useLoad } from '@/features/medicines/use-load';
import { useModalGroup } from '@/features/medicines/use-modal-group';
import { useStrings } from '@/i18n';

import { MemberHistory } from './member-history';

const close = () => closeModal('/today');

/** One person's week, streaks and past days. */
export function HistoryScreen() {
  const { memberId, groupId } = useLocalSearchParams<{ memberId: string; groupId?: string }>();
  const { group, pending } = useModalGroup(groupId);
  const t = useStrings();

  if (!group) {
    return (
      <ModalFrame title={t.history.title} accent={t.history.titleAccent} onClose={close}>
        {pending ?? <Message>{t.common.gone}</Message>}
      </ModalFrame>
    );
  }
  return <History key={`${group.id} ${memberId}`} group={group} memberId={memberId} />;
}

function History({ group, memberId }: { group: Group; memberId: string }) {
  const t = useStrings();
  const { profile } = useAuth();
  const load = useCallback(() => fetchMembers(group.id), [group.id]);
  const { data: members, failed, reload } = useLoad(load);
  useEffect(() => {
    reload();
  }, [reload]);
  const member = members?.find((each) => each.userId === memberId);
  const title =
    memberId === profile?.id ? t.history.title : t.history.theirTitle(member?.name ?? '');

  return (
    <ModalFrame title={title} accent={t.history.titleAccent} onClose={close}>
      {failed && (
        <>
          <Message tone="error">{t.history.loadFailed}</Message>
          <Button label={t.common.tryAgain} onPress={reload} />
        </>
      )}
      {!members && !failed && <Message>{t.history.loading}</Message>}
      {members && !member && <Message>{t.common.gone}</Message>}
      {member && (
        <MemberHistory
          groupId={group.id}
          memberId={memberId}
          timezone={member.timezone}
          changeKey=""
        />
      )}
    </ModalFrame>
  );
}
