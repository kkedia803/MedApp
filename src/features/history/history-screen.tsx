import { useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { closeModal } from '@/features/groups/close-modal';
import { personIn } from '@/features/permissions/circle';
import { useCircle } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';

import { MemberHistory } from './member-history';

const close = () => closeModal('/today');

/** One person's week, streaks and past days. */
export function HistoryScreen() {
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  return <History key={memberId} memberId={memberId} />;
}

function History({ memberId }: { memberId: string }) {
  const t = useStrings();
  const { data: circle, failed, reload } = useCircle();
  const member = circle && personIn(circle, memberId);
  const title =
    memberId === circle?.viewerId ? t.history.title : t.history.theirTitle(member?.name ?? '');

  return (
    <ModalFrame title={title} accent={t.history.titleAccent} onClose={close}>
      {failed && (
        <>
          <Message tone="error">{t.history.loadFailed}</Message>
          <Button label={t.common.tryAgain} onPress={reload} />
        </>
      )}
      {!circle && !failed && <Message>{t.history.loading}</Message>}
      {circle && !member && <Message>{t.common.gone}</Message>}
      {member && (
        <MemberHistory memberId={memberId} timezone={member.timezone} changeKey="" />
      )}
    </ModalFrame>
  );
}
