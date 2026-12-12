import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';
import { useGroups } from '@/features/groups/groups-provider';
import { openNotificationSettings } from '@/features/reminders/system-settings';
import { useNotificationPermission } from '@/features/reminders/use-notification-permission';

/** Profile editing, the reminder preference and account deletion arrive with later tasks. */
export function SettingsScreen() {
  const { profile, signOut } = useAuth();
  const { groups, activeGroup, failed: groupsFailed } = useGroups();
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
      {profile && <Message>{`Signed in as ${profile.display_name}`}</Message>}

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

      {failed && <Message tone="error">{"Couldn't sign out. Try again."}</Message>}
      <Button
        label={busy ? 'Signing out…' : 'Sign out'}
        variant="secondary"
        busy={busy}
        onPress={onSignOut}
      />
    </Screen>
  );
}
