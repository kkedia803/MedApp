import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';
import { ListGroup, ListRow } from '@/components/list-group';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Overline } from '@/components/section-heading';
import { closeModal } from '@/features/groups/close-modal';
import { removeMember } from '@/features/groups/groups-api';
import { useGroups } from '@/features/groups/groups-provider';
import { useStrings } from '@/i18n';

import { type Circle, listNames, type Person, personIn, shareOf } from './circle';
import { OptionCard } from './option-card';
import { setCanEdit } from './permissions-api';
import { useCircle } from './use-circle';

const close = () => closeModal('/people');

/** One person: what they may do with your medicines, and what you may do with theirs. */
export function PersonScreen() {
  const t = useStrings();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { data: circle, failed, reload } = useCircle();
  const person = circle && userId !== circle.viewerId ? personIn(circle, userId) : undefined;

  if (!circle || !person) {
    return (
      <ModalFrame calm title={t.people.title} accent={t.people.titleAccent} onClose={close}>
        {failed ? (
          <>
            <Message tone="error">{t.people.loadFailed}</Message>
            <Button label={t.common.tryAgain} onPress={reload} />
          </>
        ) : (
          <Message>{circle ? t.people.gone : t.people.loading}</Message>
        )}
      </ModalFrame>
    );
  }
  return <Permissions key={person.userId} circle={circle} person={person} reload={reload} />;
}

type Props = { circle: Circle; person: Person; reload: () => Promise<void> };

function Permissions({ circle, person, reload }: Props) {
  const t = useStrings();
  const { groups } = useGroups();
  const { userId, name } = person;
  /** What was just chosen, shown until a reload agrees. */
  const [chosen, setChosen] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<string>();
  const [removeFailed, setRemoveFailed] = useState(false);

  const canEdit = chosen ?? circle.care.editors.includes(userId);
  const theirsEditable = circle.care.editable.includes(userId);
  const mine = personIn(circle, circle.viewerId)?.memberships ?? [];
  const shared = mine.filter((each) =>
    person.memberships.some((theirs) => theirs.groupId === each.groupId),
  );
  const nameOf = (id: string) => groups?.find((group) => group.id === id)?.name ?? '';
  const inGroups = listNames(
    shared.map((each) => nameOf(each.groupId)).filter(Boolean),
    t.dates.and,
  );
  const shares = shared.map((each) => shareOf(circle, circle.viewerId, each.groupId));
  /** Groups you run, from which you may remove them. */
  const adminOf = shared.filter((each) => each.isAdmin);

  async function choose(next: boolean) {
    if (next === canEdit) return;
    setBusy(true);
    setFailed(false);
    setChosen(next);
    try {
      await setCanEdit(userId, next);
      AccessibilityInfo.announceForAccessibility(next ? t.people.canEdit : t.people.viewOnly);
      await reload();
    } catch {
      setFailed(true);
    }
    setChosen(undefined);
    setBusy(false);
  }

  async function remove(groupId: string) {
    setBusy(true);
    setRemoveFailed(false);
    try {
      await removeMember(groupId, userId);
    } catch (error) {
      // PT404: they already left. 42501: you are no longer an admin there.
      const { code } = error as { code?: string };
      if (code !== 'PT404' && code !== '42501') {
        setRemoveFailed(true);
        setBusy(false);
        return;
      }
    }
    AccessibilityInfo.announceForAccessibility(t.group.removed(name));
    setRemoving(undefined);
    setBusy(false);
    await reload();
  }

  return (
    <ModalFrame
      calm
      title={name}
      subtitle={inGroups ? t.people.inGroups(inGroups) : undefined}
      portrait={<Avatar id={userId} name={name} size={88} />}
      onClose={close}>
      <Overline>{t.people.question(name)}</Overline>
      <OptionCard
        title={t.people.view}
        points={t.people.viewPoints}
        icon="visibility"
        checked={!canEdit}
        disabled={busy}
        onPress={() => choose(false)}
      />
      <OptionCard
        title={t.people.edit}
        points={t.people.editPoints}
        icon="edit"
        checked={canEdit}
        disabled={busy}
        onPress={() => choose(true)}
      />
      {failed && <Message tone="error">{t.groups.saveFailed}</Message>}
      <Message tone="muted">{t.people.applies}</Message>
      {shares.length > 0 && !shares.includes(true) && (
        <Message tone="muted">
          {shares.includes(null) ? t.people.seesSome(name) : t.people.seesNothing(name)}
        </Message>
      )}

      <Overline>{t.people.theirs(name)}</Overline>
      <ListGroup>
        <ListRow
          icon={theirsEditable ? 'edit' : 'visibility'}
          label={theirsEditable ? t.people.youCanEdit : t.people.youCanView}
          detail={t.people.theyDecide(name)}
          onPress={() => router.push({ pathname: '/member/[memberId]', params: { memberId: userId } })}
        />
      </ListGroup>

      {adminOf.map((membership) => (
        <Button
          key={membership.groupId}
          label={t.people.removeFrom(name, nameOf(membership.groupId))}
          variant="destructive"
          disabled={busy}
          onPress={() => {
            setRemoveFailed(false);
            setRemoving(membership.groupId);
          }}
        />
      ))}
      {removing && (
        <ConfirmAction
          title={t.group.removeTitle(name)}
          accent={name}
          message={t.group.removeMessage(name, nameOf(removing))}
          cancelLabel={t.group.keepMember(name)}
          confirmLabel={t.group.removeMember(name)}
          busyLabel={t.group.removing}
          busy={busy}
          error={removeFailed ? t.group.removeFailed(name) : undefined}
          onCancel={() => setRemoving(undefined)}
          onConfirm={() => remove(removing)}
        />
      )}
    </ModalFrame>
  );
}
