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
import { type Circle, listNames } from '@/features/permissions/circle';
import { useCircle } from '@/features/permissions/use-circle';
import { ReminderToggle } from '@/features/reminders/reminder-toggle';
import { openNotificationSettings } from '@/features/reminders/system-settings';
import { useNotificationPermission } from '@/features/reminders/use-notification-permission';
import { WidgetSetting } from '@/features/widget/widget-setting';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { DeleteAccount } from './delete-account';
import { LanguageSetting } from './language-setting';

/** Sectioned: who you are, the people you share with, this phone, language, the account. */
export function SettingsScreen() {
  const t = useStrings();
  const { profile, signOut } = useAuth();
  const { groups, failed: groupsFailed } = useGroups();
  const { data: circle } = useCircle();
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

  const groupsLine = groups
    ? groups.length
      ? t.settings.inGroups(groups.length)
      : t.settings.noGroups
    : groupsFailed
      ? t.common.loadGroupFailed
      : t.common.loadingGroups;

  return (
    <ModalFrame
      calm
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

      <Overline>{t.settings.sharing}</Overline>
      <ListGroup>
        <ListRow
          icon="group"
          label={t.settings.groups}
          detail={groupsLine}
          onPress={() => router.push('/groups')}
        />
        <ListRow
          icon="edit"
          label={t.settings.whoCanEdit}
          detail={circle && editorsLine(circle, t.settings.onlyYou, t.dates.and)}
          onPress={() => router.push('/people')}
        />
      </ListGroup>

      <Overline>{t.settings.thisPhone}</Overline>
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
        {profile && <WidgetSetting userId={profile.id} />}
      </ListGroup>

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

/** Who may edit your medicines, by name. */
function editorsLine(circle: Circle, nobody: string, and: string): string {
  const names = circle.people
    .filter((person) => circle.care.editors.includes(person.userId))
    .map((person) => person.name);
  return names.length ? listNames(names, and) : nobody;
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  fill: { flex: 1 },
  version: { textAlign: 'center' },
});
