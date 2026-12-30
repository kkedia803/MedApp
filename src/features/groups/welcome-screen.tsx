import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Choice } from '@/components/choice';
import { ListGroup, ListItem } from '@/components/list-group';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Overline } from '@/components/section-heading';
import { type Circle, membersOf, shareOf } from '@/features/permissions/circle';
import { setCanEdit } from '@/features/permissions/permissions-api';
import { useCircle } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { type Group, setGroupSharing } from './groups-api';
import { useGroups } from './groups-provider';

const done = () => router.dismissTo('/today');

/**
 * Right after joining or creating a group: whether it sees your medicines, and who may edit
 * them. Leaving without saving shows nothing and lets nobody in.
 */
export function WelcomeScreen() {
  const t = useStrings();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { groups } = useGroups();
  const { data: circle, failed, reload } = useCircle();
  const group = groups?.find((each) => each.id === groupId);
  // The new group may be listed a moment after it is made.
  const listed = circle && membersOf(circle, groupId).length > 0;

  if (!group || !circle || !listed) {
    return (
      <ModalFrame calm title={t.groups.title} accent={t.groups.titleAccent} onClose={done}>
        {failed ? (
          <>
            <Message tone="error">{t.groups.loadFailed}</Message>
            <Button label={t.common.tryAgain} onPress={reload} />
          </>
        ) : (
          <Message>{t.common.loadingGroups}</Message>
        )}
        <Button label={t.welcome.notNow} variant="link" onPress={done} />
      </ModalFrame>
    );
  }
  return <Questions key={group.id} group={group} circle={circle} />;
}

function Questions({ group, circle }: { group: Group; circle: Circle }) {
  const t = useStrings();
  const { typography } = useTheme();
  const others = membersOf(circle, group.id).filter((each) => each.userId !== circle.viewerId);
  // On for a group just joined; an answer already given stays.
  const [share, setShare] = useState(() => shareOf(circle, circle.viewerId, group.id) ?? true);
  // Nobody new is ticked; those you already let edit show as they are.
  const [editors, setEditors] = useState(() => new Set(circle.care.editors));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  function toggle(userId: string) {
    setEditors((current) => {
      const next = new Set(current);
      if (!next.delete(userId)) next.add(userId);
      return next;
    });
  }

  async function save() {
    setBusy(true);
    setFailed(false);
    try {
      await setGroupSharing(group.id, share);
      for (const { userId } of others) {
        const wanted = editors.has(userId);
        if (wanted !== circle.care.editors.includes(userId)) await setCanEdit(userId, wanted);
      }
      done();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <ModalFrame calm title={t.welcome.title(group.name)} accent={group.name} onClose={done}>
      <Card>
        <Choice
          label={t.welcome.showLabel(group.name)}
          checked={share}
          disabled={busy}
          onPress={() => setShare((on) => !on)}
        />
        <Message tone="muted" style={typography.caption}>
          {share ? t.groups.showBody : t.groups.showOff}
        </Message>
      </Card>

      <Overline>{t.welcome.who}</Overline>
      {others.length === 0 ? (
        <Message tone="muted">{t.welcome.alone}</Message>
      ) : (
        <>
          <ListGroup>
            {others.map((member) => (
              <ListItem key={member.userId}>
                <Choice
                  label={member.name}
                  checked={editors.has(member.userId)}
                  disabled={busy}
                  onPress={() => toggle(member.userId)}
                />
              </ListItem>
            ))}
          </ListGroup>
          <Message tone="muted" style={typography.caption}>
            {t.welcome.whoHelp}
          </Message>
        </>
      )}

      {failed && <Message tone="error">{t.welcome.failed}</Message>}
      <Button label={busy ? t.common.saving : t.welcome.save} busy={busy} onPress={save} />
      <Button label={t.welcome.notNow} variant="link" disabled={busy} onPress={done} />
    </ModalFrame>
  );
}
