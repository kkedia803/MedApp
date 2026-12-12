import { router } from 'expo-router';
import { Fragment, useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { SectionHeading } from '@/components/section-heading';
import { SelectField } from '@/components/select-field';
import { useAuth } from '@/features/auth/auth-provider';
import { GroupTab } from '@/features/groups/group-tab';
import type { Group } from '@/features/groups/groups-api';

import { MedicineList } from './medicine-list';
import { useGroupMedicines } from './use-group-medicines';

export function MedicinesScreen() {
  return (
    <GroupTab title="Medicines" empty="Create or join a group to add medicines.">
      {(group) => <GroupMedicines key={group.id} group={group} />}
    </GroupTab>
  );
}

const EVERYONE = 'everyone';

function GroupMedicines({ group }: { group: Group }) {
  const { profile } = useAuth();
  const { data, failed, reload } = useGroupMedicines(group.id);
  const [filter, setFilter] = useState(EVERYONE);

  const problem = failed && (
    <>
      <Message tone="error">{"Couldn't load medicines."}</Message>
      <Button label="Try again" onPress={reload} />
    </>
  );
  if (!data) return problem || <Message>Loading medicines…</Message>;

  const { members, medicines } = data;
  const isMe = (userId: string) => userId === profile?.id;
  // You first, then by name.
  const sorted = [...members].sort(
    (a, b) => Number(isMe(b.userId)) - Number(isMe(a.userId)) || a.name.localeCompare(b.name),
  );
  // A filtered member who has since left falls back to everyone.
  const chosen = sorted.find((member) => member.userId === filter);
  const sections = (chosen ? [chosen] : sorted)
    .map((owner) => ({
      owner,
      medicines: medicines.filter((medicine) => medicine.forUserId === owner.userId),
    }))
    .filter((section) => section.medicines.length > 0);

  return (
    <>
      {problem}
      <SelectField
        label="Member"
        value={chosen?.userId ?? EVERYONE}
        options={[
          { value: EVERYONE, label: 'Everyone' },
          ...sorted.map((member) => ({ value: member.userId, label: member.name })),
        ]}
        onChange={setFilter}
      />
      <Button
        label="Add medicine"
        onPress={() =>
          router.push({
            pathname: '/medicine/add',
            params: { groupId: group.id, ...(chosen && { memberId: chosen.userId }) },
          })
        }
      />
      {sections.length === 0 && !failed && (
        <Message>
          {chosen ? `No medicines for ${chosen.name} yet.` : 'No medicines in this group yet.'}
        </Message>
      )}
      {sections.map(({ owner, medicines: owned }) => (
        <Fragment key={owner.userId}>
          <SectionHeading>{isMe(owner.userId) ? `${owner.name} · You` : owner.name}</SectionHeading>
          <MedicineList medicines={owned} owner={owner} members={members} />
        </Fragment>
      ))}
    </>
  );
}
