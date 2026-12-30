import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Choice } from '@/components/choice';
import { ConfirmAction } from '@/components/confirm-action';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { listNames, membersOf, type Person, shareOf, type Circle } from '@/features/permissions/circle';
import { PersonRow } from '@/features/permissions/person-row';
import { Section } from '@/features/permissions/section';
import { useCircle } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { closeModal } from './close-modal';
import { type Group, setGroupSharing } from './groups-api';
import { useGroups } from './groups-provider';
import { LeaveGroup } from './leave-group';

const close = () => closeModal('/groups');

/** One group: what it sees of yours, and its people by what they may do. */
export function GroupScreen() {
  const t = useStrings();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { groups, failed, reload } = useGroups();
  const { data: circle, failed: peopleFailed, reload: reloadPeople } = useCircle();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const group = groups?.find((each) => each.id === groupId);

  if (!group || !circle) {
    return (
      <ModalFrame calm title={t.groups.title} accent={t.groups.titleAccent} onClose={close}>
        {failed || peopleFailed ? (
          <>
            <Message tone="error">{t.groups.loadFailed}</Message>
            <Button
              label={t.common.tryAgain}
              onPress={() => {
                reload();
                reloadPeople();
              }}
            />
          </>
        ) : groups && !group ? (
          <>
            <Message>{t.groups.gone}</Message>
            <Button label={t.groups.back} onPress={() => router.dismissTo('/groups')} />
          </>
        ) : (
          <Message>{t.common.loadingGroups}</Message>
        )}
      </ModalFrame>
    );
  }
  return <Details key={group.id} group={group} circle={circle} reload={reloadPeople} />;
}

type DetailsProps = { group: Group; circle: Circle; reload: () => Promise<void> };

function Details({ group, circle, reload }: DetailsProps) {
  const t = useStrings();
  const { forget } = useGroups();
  const { spacing } = useTheme();
  const members = membersOf(circle, group.id);
  const me = members.find((member) => member.userId === circle.viewerId);
  const others = members.filter((member) => member !== me);
  const editors = others.filter((member) => circle.care.editors.includes(member.userId));
  const viewers = others.filter((member) => !editors.includes(member));
  const people = t.groups.people(members.length);
  // The last word of the name, as the other titles have one.
  const accent = group.name.trim().split(' ').at(-1);

  const rows = (list: Person[], editor: boolean) =>
    list.map((member) => (
      <PersonRow
        key={member.userId}
        id={member.userId}
        name={member.name}
        detail={
          circle.care.editable.includes(member.userId)
            ? editor
              ? t.groups.youCanEditTheirsToo
              : t.groups.youCanEditTheirs
            : undefined
        }
        onPress={() =>
          router.push({ pathname: '/people/[userId]', params: { userId: member.userId } })
        }
      />
    ));

  return (
    <ModalFrame
      calm
      title={group.name}
      accent={accent}
      subtitle={me?.isAdmin ? t.groups.peopleAdmin(people) : people}
      onClose={close}>
      <Sharing group={group} circle={circle} editors={editors} reload={reload} />
      <Button
        label={t.family.inviteSomeone}
        icon="person_add"
        variant="quiet"
        onPress={() => router.push({ pathname: '/group/invite', params: { groupId: group.id } })}
      />

      {others.length === 0 ? (
        <Message tone="muted">{t.group.firstMember}</Message>
      ) : (
        <View style={{ gap: spacing.xl }}>
          <Section title={t.groups.canEdit} icon="edit" count={editors.length} strong>
            {rows(editors, true)}
          </Section>
          <Section title={t.groups.viewOnly} icon="visibility" count={viewers.length}>
            {rows(viewers, false)}
          </Section>
          <Message tone="muted" style={styles.centre}>
            {t.groups.tapPerson}
          </Message>
        </View>
      )}

      <LeaveGroup
        group={group}
        onlyMember={others.length === 0}
        onLeft={() => {
          forget(group.id);
          router.dismissTo('/groups');
        }}
      />
      <Message tone="muted" style={styles.centre}>
        {t.groups.staysWithYou}
      </Message>
    </ModalFrame>
  );
}

type SharingProps = { group: Group; circle: Circle; editors: Person[]; reload: () => Promise<void> };

/** "Show my medicines to this group": asked before it is turned on. */
function Sharing({ group, circle, editors, reload }: SharingProps) {
  const t = useStrings();
  const { typography } = useTheme();
  /** What was just chosen, shown until a reload agrees. */
  const [chosen, setChosen] = useState<boolean>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const shares = chosen ?? shareOf(circle, circle.viewerId, group.id) ?? null;
  const names = listNames(
    editors.map((each) => each.name),
    t.dates.and,
  );

  async function set(share: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      await setGroupSharing(group.id, share);
      setChosen(share);
      AccessibilityInfo.announceForAccessibility(
        share ? t.groups.shownHere : t.groups.hiddenHere,
      );
      await reload();
      setChosen(undefined);
    } catch {
      setFailed(true);
    }
    setAsking(false);
    setBusy(false);
  }

  return (
    <Card>
      {shares === null ? (
        <>
          <Message style={typography.label}>{t.groups.showSwitch}</Message>
          <Message tone="muted" style={typography.caption}>
            {t.groups.showUnset}
          </Message>
          <Button label={t.groups.show} compact disabled={busy} onPress={() => setAsking(true)} />
          <Button label={t.groups.hide} variant="secondary" compact disabled={busy} onPress={() => set(false)} />
        </>
      ) : (
        <>
          <Choice
            label={t.groups.showSwitch}
            checked={shares}
            disabled={busy}
            onPress={() => (shares ? set(false) : setAsking(true))}
          />
          <Message tone="muted" style={typography.caption}>
            {shares ? t.groups.showOn : t.groups.showOff}
          </Message>
        </>
      )}
      {failed && <Message tone="error">{t.groups.saveFailed}</Message>}
      {asking && (
        <ConfirmAction
          title={t.groups.showTitle(group.name)}
          accent={t.groups.showAccent(group.name)}
          message={[t.groups.showBody, names && t.groups.showEditors(names)].filter(Boolean).join(' ')}
          cancelLabel={t.common.cancel}
          confirmLabel={t.groups.show}
          confirmVariant="primary"
          busyLabel={t.common.saving}
          busy={busy}
          error={failed ? t.groups.saveFailed : undefined}
          onCancel={() => setAsking(false)}
          onConfirm={() => set(true)}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({ centre: { textAlign: 'center' } });
