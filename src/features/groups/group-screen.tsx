import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';
import { useTheme } from '@/theme/use-theme';

import { fetchMembers, type Group, leaveGroup, type Member, removeMember } from './groups-api';
import { useGroups } from './groups-provider';

type Loaded = { groupId: string; members: Member[] | null; failed: boolean };

export function GroupScreen() {
  const { groups, activeGroup, failed, reload, select, forget } = useGroups();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  /** The group being switched to; it becomes active once its members load. */
  const [target, setTarget] = useState<Group | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [switchFailed, setSwitchFailed] = useState<string | null>(null);
  const latest = useRef(0);
  const activeId = activeGroup?.id;

  const loadMembers = useCallback(async (groupId: string) => {
    const request = ++latest.current;
    try {
      const members = await fetchMembers(groupId);
      if (request === latest.current) setLoaded({ groupId, members, failed: false });
    } catch {
      if (request !== latest.current) return;
      setLoaded((previous) => ({
        groupId,
        members: previous?.groupId === groupId ? previous.members : null,
        failed: true,
      }));
    }
  }, []);

  // Others may have joined, left or removed you since this tab was last in front.
  useFocusEffect(
    useCallback(() => {
      reload();
      if (activeId) loadMembers(activeId);
    }, [reload, loadMembers, activeId]),
  );

  async function switchTo(group: Group) {
    setChoosing(false);
    setSwitchFailed(null);
    if (group.id === activeId) return;
    setTarget(group);
    try {
      const members = await fetchMembers(group.id);
      latest.current += 1; // Anything still loading is about the old group.
      setLoaded({ groupId: group.id, members, failed: false });
      select(group.id);
    } catch {
      setSwitchFailed(group.name); // And stay on the group we had.
    }
    setTarget(null);
  }

  const shown = target ?? activeGroup;
  const current = loaded && loaded.groupId === shown?.id ? loaded : null;

  return (
    <Screen edges={['top', 'left', 'right']}>
      <Title>Group</Title>
      {failed && (
        <>
          <Message tone="error">{"Couldn't load your group."}</Message>
          <Button label="Try again" onPress={reload} />
        </>
      )}
      {!groups && !failed && <Message>Loading your groups…</Message>}

      {groups && !shown && !failed && <Message>{"You haven't joined a group yet."}</Message>}

      {groups && shown && (
        <>
          {groups.length > 1 ? (
            <Button
              label={`${shown.name} ▾`}
              accessibilityLabel={`Group, ${shown.name}. Change`}
              variant="secondary"
              disabled={target !== null}
              onPress={() => setChoosing((open) => !open)}
            />
          ) : (
            <Message>{shown.name}</Message>
          )}
          {choosing &&
            groups.map((group) => (
              <Button
                key={group.id}
                label={group.id === activeId ? `✓ ${group.name}` : group.name}
                accessibilityLabel={`Show ${group.name}`}
                variant="secondary"
                onPress={() => switchTo(group)}
              />
            ))}
          {switchFailed && (
            <Message tone="error">{`Couldn't switch to ${switchFailed}. Try again.`}</Message>
          )}
          {!target && (
            <Button label="Invite" onPress={() => router.push('/group/invite')} />
          )}

          <Message>Members</Message>
          {current?.failed && (
            <>
              <Message tone="error">{"Couldn't load your group's members."}</Message>
              <Button label="Reload members" onPress={() => loadMembers(shown.id)} />
            </>
          )}
          {!current?.members && !current?.failed && <Message>Loading members…</Message>}
          {current?.members && !target && (
            // Keyed, so an open confirmation never carries over to another group.
            <Members
              key={shown.id}
              group={shown}
              members={current.members}
              reloadMembers={() => loadMembers(shown.id)}
              onStale={reload}
            />
          )}
        </>
      )}

      {groups && (
        <>
          <Button label="Create group" variant="secondary" onPress={() => router.push('/group/create')} />
          <Button label="Join group" variant="secondary" onPress={() => router.push('/group/join')} />
        </>
      )}
      {groups && shown && !target && current?.members && (
        <Leave
          key={shown.id}
          group={shown}
          onlyMember={current.members.length === 1}
          onLeft={() => forget(shown.id)}
        />
      )}
    </Screen>
  );
}

const codeOf = (error: unknown) => (error as { code?: string }).code;

type MembersProps = {
  group: Group;
  members: Member[];
  reloadMembers: () => void;
  onStale: () => void;
};

function Members({ group, members, reloadMembers, onStale }: MembersProps) {
  const { profile } = useAuth();
  const { colors, spacing, radii } = useTheme();
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const isMe = (member: Member) => member.userId === profile?.id;
  const amAdmin = members.some((member) => isMe(member) && member.isAdmin);
  // You first, then by name.
  const sorted = [...members].sort(
    (a, b) => Number(isMe(b)) - Number(isMe(a)) || a.name.localeCompare(b.name),
  );

  function ask(userId: string | null) {
    setRemoving(userId);
    setError(undefined);
  }

  async function remove(member: Member) {
    setBusy(true);
    setError(undefined);
    try {
      await removeMember(group.id, member.userId);
      AccessibilityInfo.announceForAccessibility(`${member.name} was removed`);
    } catch (problem) {
      // PT404: they already left. 42501: you are no longer an admin here.
      const code = codeOf(problem);
      if (code !== 'PT404' && code !== '42501') {
        setError(`Couldn't remove ${member.name}. Try again.`);
        setBusy(false);
        return;
      }
      if (code === '42501') onStale();
    }
    setRemoving(null);
    setBusy(false);
    reloadMembers();
  }

  return (
    <>
      {sorted.map((member) => (
        <View
          key={member.userId}
          style={{
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radii.card,
            backgroundColor: colors.surface,
          }}>
          <Message>{isMe(member) ? `${member.name} · You` : member.name}</Message>
          {member.isAdmin && <Message tone="muted">Admin</Message>}
          <Button
            label="View member"
            accessibilityLabel={`View ${member.name}`}
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/member/[memberId]',
                params: { memberId: member.userId, groupId: group.id },
              })
            }
          />
          {amAdmin && !isMe(member) && removing !== member.userId && (
            <Button
              label="Remove"
              accessibilityLabel={`Remove ${member.name}`}
              variant="secondary"
              disabled={busy}
              onPress={() => ask(member.userId)}
            />
          )}
          {removing === member.userId && (
            <ConfirmAction
              message={`Remove ${member.name} from ${group.name}? This deletes their medicines and doses in this group. Unused invite codes for the group stop working.`}
              cancelLabel={`Keep ${member.name}`}
              confirmLabel={`Remove ${member.name}`}
              busyLabel="Removing…"
              busy={busy}
              error={error}
              onCancel={() => ask(null)}
              onConfirm={() => remove(member)}
            />
          )}
        </View>
      ))}
      {members.length === 1 && <Message tone="muted">{"You're the first member."}</Message>}
    </>
  );
}

type LeaveProps = { group: Group; onlyMember: boolean; onLeft: () => void };

function Leave({ group, onlyMember, onLeft }: LeaveProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function leave() {
    setBusy(true);
    setFailed(false);
    try {
      await leaveGroup(group.id);
    } catch (error) {
      // 42501: already not a member, so just catch up.
      if (codeOf(error) !== '42501') {
        setFailed(true);
        setBusy(false);
        return;
      }
    }
    onLeft();
  }

  if (!open) {
    return <Button label={`Leave ${group.name}`} variant="secondary" onPress={() => setOpen(true)} />;
  }

  const lost = 'This deletes your medicines and doses in this group, and your invite codes stop working.';
  return (
    <ConfirmAction
      message={
        onlyMember
          ? `Leave ${group.name}? ${lost} You're the only member, so the group will be deleted.`
          : `Leave ${group.name}? ${lost}`
      }
      cancelLabel="Stay"
      confirmLabel="Leave group"
      busyLabel="Leaving…"
      busy={busy}
      error={failed ? "Couldn't leave the group. Try again." : undefined}
      onCancel={() => {
        setOpen(false);
        setFailed(false);
      }}
      onConfirm={leave}
    />
  );
}
