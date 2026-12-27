import Constants from 'expo-constants';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ListGroup, ListItem, ListRow } from '@/components/list-group';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Overline } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import { closeModal } from '@/features/groups/close-modal';
import { useGroups } from '@/features/groups/groups-provider';
import { ReminderToggle } from '@/features/reminders/reminder-toggle';
import { openNotificationSettings } from '@/features/reminders/system-settings';
import { useNotificationPermission } from '@/features/reminders/use-notification-permission';
import { WidgetSetting } from '@/features/widget/widget-setting';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { DeleteAccount } from './delete-account';
import { LanguageSetting } from './language-setting';
import { LeaveActiveGroup } from './leave-active-group';

/** One compact list: who you are, reminders, your family, and the account. */
export function SettingsScreen() {
  const t = useStrings();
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
    <ModalFrame
      title={t.settings.title}
      accent={t.settings.titleAccent}
      onClose={() => closeModal('/today')}>

      {profile && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.settings.editProfileLabel(profile.display_name)}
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
              {t.settings.editProfile}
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

      <Overline>{t.settings.reminders}</Overline>
      <ListGroup>
        <ListItem>{profile && <ReminderToggle userId={profile.id} />}</ListItem>
        {permission === 'denied' && (
          <ListRow
            icon="notifications_off"
            tone="danger"
            label={t.settings.blocked}
            value={t.settings.openSettings}
            onPress={() => openNotificationSettings().catch(() => {})}
          />
        )}
        <ListRow
          icon="notifications"
          label={t.settings.setUp}
          onPress={() => router.push('/reminders/setup')}
        />
      </ListGroup>

      <Overline>{t.settings.family}</Overline>
      <ListGroup>
        {activeGroup ? (
          <ListRow
            icon="group"
            label={activeGroup.name}
            value={t.settings.manage}
            onPress={() => router.push('/group/manage')}
          />
        ) : (
          <>
            <ListItem>
              <Message tone="muted">
                {groups && !groupsFailed
                  ? t.common.notJoined
                  : groupsFailed
                    ? t.common.loadGroupFailed
                    : t.common.loadingGroups}
              </Message>
            </ListItem>
            <ListRow icon="group" label={t.settings.goToFamily} onPress={() => router.navigate('/group')} />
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
                label={t.group.leave(activeGroup.name)}
                onPress={open}
              />
            )}
          />
        )}
      </ListGroup>

      {profile && <WidgetSetting userId={profile.id} />}

      {profile && <LanguageSetting />}

      <Overline>{t.settings.account}</Overline>
      <ListGroup>
        {failed && (
          <ListItem>
            <Message tone="error">{t.common.signOutFailed}</Message>
          </ListItem>
        )}
        <ListRow
          icon="logout"
          chevron={false}
          busy={busy}
          label={busy ? t.settings.signingOut : t.common.signOut}
          onPress={onSignOut}
        />
        {profile && (
          <DeleteAccount
            userId={profile.id}
            trigger={(open) => (
              <ListRow icon="delete" tone="danger" chevron={false} label={t.settings.deleteAccount} onPress={open} />
            )}
          />
        )}
      </ListGroup>

      <Message tone="muted" style={[typography.caption, styles.version]}>
        {`MedApp ${Constants.expoConfig?.version ?? ''}`.trim()}
      </Message>
    </ModalFrame>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  fill: { flex: 1 },
  version: { textAlign: 'center' },
});
