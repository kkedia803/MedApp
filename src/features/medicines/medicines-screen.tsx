import { Message } from '@/components/message';
import { GroupTab } from '@/features/groups/group-tab';

/** Placeholder until task #7. It must not claim there are no medicines. */
export function MedicinesScreen() {
  return (
    <GroupTab title="Medicines" empty="Create or join a group to add medicines.">
      {() => <Message>Adding and viewing medicines comes in a later update.</Message>}
    </GroupTab>
  );
}
