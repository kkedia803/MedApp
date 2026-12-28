import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { useAuth } from '@/features/auth/auth-provider';
import { closeModal } from '@/features/groups/close-modal';
import { useModalGroup } from '@/features/medicines/use-modal-group';
import { useStrings } from '@/i18n';

import { PersonDay } from './person-day';

/** Another member's day: the same screen as yours, for them. */
export function PersonScreen() {
  const { memberId, groupId } = useLocalSearchParams<{ memberId: string; groupId?: string }>();
  const { group, pending } = useModalGroup(groupId);
  const { profile } = useAuth();
  const t = useStrings();
  // Gone for a moment while signing out.
  if (!profile) return null;

  if (!group) {
    return (
      <ModalFrame title={t.medicines.memberDetails} onClose={closeModal}>
        {pending ?? (
          <>
            <Message>{t.common.gone}</Message>
            <Button label={t.common.backToGroup} onPress={() => router.dismissTo('/group')} />
          </>
        )}
      </ModalFrame>
    );
  }
  const viewer = { id: profile.id, name: profile.display_name, timezone: profile.timezone };
  return (
    <PersonDay
      key={`${group.id} ${memberId}`}
      group={group}
      viewer={viewer}
      memberId={memberId}
      person
    />
  );
}
