import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { SectionHeading } from '@/components/section-heading';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';
import { useGroups } from '@/features/groups/groups-provider';
import { ReminderToggle } from '@/features/reminders/reminder-toggle';
import { openNotificationSettings } from '@/features/reminders/system-settings';
import { useNotificationPermission } from '@/features/reminders/use-notification-permission';

import { DeleteAccount } from './delete-account';
import { LeaveActiveGroup } from './leave-active-group';

export function SettingsScreen() {
  const { profile, signOut } = useAuth();
  const { groups, activeGroup, failed: groupsFailed, forget } = useGroups();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { permission } = useNotificationPermission();

  async function onSignOut() {
    setBusy(true);
    setFailed(false);
    try {
      await signOut();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Screen edges={['top', 'left', 'right']}>
      <Title>Settings</Title>
      <Message tone="muted">Automatic updates are working · 13 December</Message>
      {profile && (
        <>
          <Message>{`Signed in as ${profile.display_name}`}</Message>
          <Button
            label="Edit profile"
            variant="secondary"
            onPress={() => router.push('/edit-profile')}
          />
        </>
      )}

      <SectionHeading>Reminders</SectionHeading>
      {profile && <ReminderToggle userId={profile.id} />}
      {permission === 'denied' && (
        <>
          <Message tone="error">Reminders are blocked</Message>
          <Button
            label="Open settings"
            variant="secondary"
            onPress={() => openNotificationSettings().catch(() => {})}
          />
        </>
      )}
      <Button
        label="Set up reminders"
        variant="secondary"
        onPress={() => router.push('/reminders/setup')}
      />

      <SectionHeading>Group</SectionHeading>
      {activeGroup ? (
        <Message>{`Group · ${activeGroup.name}`}</Message>
      ) : (
        <Message tone="muted">
          {groups && !groupsFailed
            ? "You haven't joined a group yet."
            : groupsFailed
              ? "Couldn't load your group."
              : 'Loading your groups…'}
        </Message>
      )}
      <Button
        label={activeGroup ? 'Manage group' : 'Go to Group'}
        variant="secondary"
        onPress={() => router.navigate('/group')}
      />
      {activeGroup && (
        <LeaveActiveGroup
          key={activeGroup.id}
          group={activeGroup}
          onLeft={() => forget(activeGroup.id)}
        />
      )}

      <SectionHeading>Account</SectionHeading>

      {failed && <Message tone="error">{"Couldn't sign out. Try again."}</Message>}
      <Button
        label={busy ? 'Signing out…' : 'Sign out'}
        variant="secondary"
        busy={busy}
        onPress={onSignOut}
      />
      {profile && <DeleteAccount userId={profile.id} />}
    </Screen>
  );
}
