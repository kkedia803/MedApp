import { router, useLocalSearchParams } from 'expo-router';

import { useStrings } from '@/i18n';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { SectionHeading } from '@/components/section-heading';
import { MemberSummary } from '@/features/doses/member-summary';
import { TodaysDoses } from '@/features/doses/todays-doses';
import { closeModal } from '@/features/groups/close-modal';
import type { Group } from '@/features/groups/groups-api';
import { MemberHistory } from '@/features/history/member-history';

import { MedicineList } from './medicine-list';
import { useGroupMedicines } from './use-group-medicines';
import { useModalGroup } from './use-modal-group';

export function MemberDetailScreen() {
  const t = useStrings();
  const { memberId, groupId } = useLocalSearchParams<{ memberId: string; groupId?: string }>();
  const { group, pending } = useModalGroup(groupId);

  if (!group) {
    return (
      <ModalFrame title={t.medicines.memberDetails} onClose={closeModal}>
        {pending ?? <Unavailable />}
      </ModalFrame>
    );
  }
  return <Member key={`${group.id} ${memberId}`} group={group} memberId={memberId} />;
}

function Unavailable() {
  const t = useStrings();
  return (
    <>
      <Message>{t.common.gone}</Message>
      <Button label={t.common.backToGroup} onPress={() => router.dismissTo('/group')} />
    </>
  );
}

function Member({ group, memberId }: { group: Group; memberId: string }) {
  const t = useStrings();
  const { data, failed, reload } = useGroupMedicines(group.id);
  const member = data?.members.find((each) => each.userId === memberId);
  const medicines = data?.medicines.filter((medicine) => medicine.forUserId === memberId) ?? [];

  return (
    <ModalFrame
      title={member?.name ?? t.medicines.memberDetails}
      subtitle={group.name}
      portrait={member && <Avatar id={member.userId} name={member.name} size={96} />}
      onClose={closeModal}>
      {failed && (
        <>
          <Message tone="error">{t.medicines.loadMemberFailed}</Message>
          <Button label={t.common.tryAgain} onPress={reload} />
        </>
      )}
      {!data && !failed && <Message>{t.medicines.loadingMember}</Message>}
      {data && !member && <Unavailable />}
      {data && member && (
        <>
          <TodaysDoses
            groupId={group.id}
            memberId={memberId}
            medicines={medicines}
            reloadMedicines={reload}
            heading={<SectionHeading>{t.dose.todaysDoses}</SectionHeading>}
            summary={(doses) => <MemberSummary member={member} doses={doses} />}
            footer={(changeKey) => (
              <MemberHistory
                groupId={group.id}
                memberId={memberId}
                timezone={member.timezone}
                changeKey={changeKey}
              />
            )}
          />
          <SectionHeading>{t.medicines.heading}</SectionHeading>
          {medicines.length === 0 && <Message>{t.medicines.noneFor(member.name)}</Message>}
          <MedicineList medicines={medicines} owner={member} members={data.members} />
          <Button
            label={t.medicines.addFor(member.name)}
            variant="secondary"
            icon="add"
            onPress={() =>
              router.push({
                pathname: '/medicine/add',
                params: { groupId: group.id, memberId },
              })
            }
          />
        </>
      )}
    </ModalFrame>
  );
}
