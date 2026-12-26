import { router, useLocalSearchParams } from 'expo-router';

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
  const { memberId, groupId } = useLocalSearchParams<{ memberId: string; groupId?: string }>();
  const { group, pending } = useModalGroup(groupId);

  if (!group) {
    return (
      <ModalFrame title="Member details" onClose={closeModal}>
        {pending ?? <Unavailable />}
      </ModalFrame>
    );
  }
  return <Member key={`${group.id} ${memberId}`} group={group} memberId={memberId} />;
}

function Unavailable() {
  return (
    <>
      <Message>This item is no longer available.</Message>
      <Button label="Back to Group" onPress={() => router.dismissTo('/group')} />
    </>
  );
}

function Member({ group, memberId }: { group: Group; memberId: string }) {
  const { data, failed, reload } = useGroupMedicines(group.id);
  const member = data?.members.find((each) => each.userId === memberId);
  const medicines = data?.medicines.filter((medicine) => medicine.forUserId === memberId) ?? [];

  return (
    <ModalFrame
      title={member?.name ?? 'Member details'}
      subtitle={group.name}
      portrait={member && <Avatar id={member.userId} name={member.name} size={96} />}
      onClose={closeModal}>
      {failed && (
        <>
          <Message tone="error">{"Couldn't load this member."}</Message>
          <Button label="Try again" onPress={reload} />
        </>
      )}
      {!data && !failed && <Message>Loading member details…</Message>}
      {data && !member && <Unavailable />}
      {data && member && (
        <>
          <TodaysDoses
            groupId={group.id}
            memberId={memberId}
            medicines={medicines}
            heading={<SectionHeading>{"Today's doses"}</SectionHeading>}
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
          <SectionHeading>Medicines</SectionHeading>
          {medicines.length === 0 && <Message>{`No medicines for ${member.name} yet.`}</Message>}
          <MedicineList medicines={medicines} owner={member} members={data.members} />
          <Button
            label={`Add medicine for ${member.name}`}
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
