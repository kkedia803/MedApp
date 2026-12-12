import { Message } from '@/components/message';
import { GroupTab } from '@/features/groups/group-tab';

/** Placeholder until task #10. It must not claim there are no doses. */
export function TodayScreen() {
  return (
    <GroupTab title="Today" empty="Create or join a group to see today's doses.">
      {() => <Message>{"Today's doses will show here in a later update."}</Message>}
    </GroupTab>
  );
}
