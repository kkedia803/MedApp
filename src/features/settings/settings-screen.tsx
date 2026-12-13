import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Overline } from '@/components/section-heading';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';
import { useGroups } from '@/features/groups/groups-provider';
import { ReminderToggle } from '@/features/reminders/reminder-toggle';
import { openNotificationSettings } from '@/features/reminders/system-settings';
import { useNotificationPermission } from '@/features/reminders/use-notification-permission';
import { useTheme } from '@/theme/use-theme';

import { DeleteAccount } from './delete-account';
import { LeaveActiveGroup } from './leave-active-group';

export function SettingsScreen() {
  const { profile, signOut } = useAuth();
  const { groups, activeGroup, failed: groupsFailed, forget } = useGroups();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { permission } = useNotificationPermission();
  const { colors, typography, spacing, radii } = useTheme();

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
      <Title accent="ings">Settings</Title>
      {profile && (
        <Card>
          <View style={[styles.who, { gap: spacing.md }]}>
            <Avatar id={profile.id} name={profile.display_name} size={56} />
            <Message style={[typography.doseName, styles.fill]}>{`Signed in as ${profile.display_name}`}</Message>
          </View>
          <Button label="Edit profile" variant="quiet" onPress={() => router.push('/edit-profile')} />
        </Card>
      )}

      <Overline>Reminders</Overline>
      <Card>
        {profile && <ReminderToggle userId={profile.id} />}
        {permission === 'denied' && (
          <View
            style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radii.control, backgroundColor: colors.missedSurface }}>
            <Message tone="error">Reminders are blocked</Message>
            <Button
              label="Open settings"
              variant="danger"
              compact
              onPress={() => openNotificationSettings().catch(() => {})}
            />
          </View>
        )}
        <Button label="Set up reminders" variant="quiet" onPress={() => router.push('/reminders/setup')} />
      </Card>

      <Overline>Group</Overline>
      <Card>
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
          label={activeGroup ? 'Manage group' : 'Go to Family'}
          variant="quiet"
          onPress={() => (activeGroup ? router.push('/group/manage') : router.navigate('/group'))}
        />
        {activeGroup && (
          <LeaveActiveGroup
            key={activeGroup.id}
            group={activeGroup}
            onLeft={() => forget(activeGroup.id)}
          />
        )}
      </Card>

      <Overline>Account</Overline>
      <Card>
        {failed && <Message tone="error">{"Couldn't sign out. Try again."}</Message>}
        <Button
          label={busy ? 'Signing out…' : 'Sign out'}
          variant="secondary"
          busy={busy}
          onPress={onSignOut}
        />
        {profile && <DeleteAccount userId={profile.id} />}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
