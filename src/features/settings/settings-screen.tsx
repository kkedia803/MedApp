import Constants from 'expo-constants';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ListGroup, ListItem, ListRow } from '@/components/list-group';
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

/** One compact list: who you are, reminders, your family, and the account. */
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${profile.display_name}. Edit profile`}
          onPress={() => router.push('/edit-profile')}
          android_ripple={{ color: colors.soft }}
          style={[
            styles.profile,
            {
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radii.card,
              borderColor: colors.hairline,
              backgroundColor: colors.surface,
            },
          ]}>
          <Avatar id={profile.id} name={profile.display_name} size={48} />
          <View style={styles.fill}>
            <Message style={typography.doseName}>{profile.display_name}</Message>
            <Message tone="muted" style={typography.caption}>
              Edit profile
            </Message>
          </View>
          <SymbolView
            name={{ android: 'chevron_right' }}
            size={22}
            tintColor={colors.mutedText}
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>
      )}

      <Overline>Reminders</Overline>
      <ListGroup>
        <ListItem>{profile && <ReminderToggle userId={profile.id} />}</ListItem>
        {permission === 'denied' && (
          <ListRow
            icon="notifications_off"
            tone="danger"
            label="Reminders are blocked"
            value="Open settings"
            onPress={() => openNotificationSettings().catch(() => {})}
          />
        )}
        <ListRow
          icon="notifications"
          label="Set up reminders"
          onPress={() => router.push('/reminders/setup')}
        />
      </ListGroup>

      <Overline>Family</Overline>
      <ListGroup>
        {activeGroup ? (
          <ListRow
            icon="group"
            label={activeGroup.name}
            value="Manage"
            onPress={() => router.push('/group/manage')}
          />
        ) : (
          <>
            <ListItem>
              <Message tone="muted">
                {groups && !groupsFailed
                  ? "You haven't joined a group yet."
                  : groupsFailed
                    ? "Couldn't load your group."
                    : 'Loading your groups…'}
              </Message>
            </ListItem>
            <ListRow icon="group" label="Go to Family" onPress={() => router.navigate('/group')} />
          </>
        )}
        {activeGroup && (
          <LeaveActiveGroup
            key={activeGroup.id}
            group={activeGroup}
            onLeft={() => forget(activeGroup.id)}
            trigger={(open) => (
              <ListRow
                icon="group_remove"
                tone="danger"
                chevron={false}
                label={`Leave ${activeGroup.name}`}
                onPress={open}
              />
            )}
          />
        )}
      </ListGroup>

      <Overline>Account</Overline>
      <ListGroup>
        {failed && (
          <ListItem>
            <Message tone="error">{"Couldn't sign out. Try again."}</Message>
          </ListItem>
        )}
        <ListRow
          icon="logout"
          chevron={false}
          busy={busy}
          label={busy ? 'Signing out…' : 'Sign out'}
          onPress={onSignOut}
        />
        {profile && (
          <DeleteAccount
            userId={profile.id}
            trigger={(open) => (
              <ListRow icon="delete" tone="danger" chevron={false} label="Delete account" onPress={open} />
            )}
          />
        )}
      </ListGroup>

      <Message tone="muted" style={[typography.caption, styles.version]}>
        {`MedApp ${Constants.expoConfig?.version ?? ''}`.trim()}
      </Message>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  fill: { flex: 1 },
  version: { textAlign: 'center' },
});
