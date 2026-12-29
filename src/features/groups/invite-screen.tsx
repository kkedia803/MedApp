import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { AccessibilityInfo, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Orb } from '@/components/orb';
import { Overline } from '@/components/section-heading';
import { language, useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { closeModal } from './close-modal';
import { createInvite, type Invite } from './groups-api';
import { useGroups } from './groups-provider';
import { inviteMessage } from './invite-link';

const formatExpiry = (iso: string) =>
  new Date(iso).toLocaleString(language() === 'hi' ? 'hi-IN' : undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

export function InviteScreen() {
  const t = useStrings();
  const { groups, activeGroup, reload } = useGroups();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const { colors, typography, spacing } = useTheme();
  const [invite, setInvite] = useState<(Invite & { groupId: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'muted' | 'error' }>();

  const group = groupId ? groups?.find((each) => each.id === groupId) : activeGroup;
  if (!group) {
    return (
      <ModalFrame calm title={t.invite.title} onClose={closeModal}>
        <Message>{t.common.gone}</Message>
        <Button label={t.common.backToGroup} onPress={closeModal} />
      </ModalFrame>
    );
  }
  const current = invite?.groupId === group.id ? invite : null;
  const groupOf = group.id;

  async function create() {
    setBusy(true);
    setFailed(false);
    setExpired(false);
    setNotice(undefined);
    try {
      setInvite({ ...(await createInvite(groupOf)), groupId: groupOf });
    } catch (error) {
      setFailed(true);
      // 42501: no longer a member, so catch up.
      if ((error as { code?: string }).code === '42501') reload();
    }
    setBusy(false);
  }

  /** The screen may have been left open past the expiry. */
  function stillValid(shown: Invite) {
    if (Date.parse(shown.expiresAt) > Date.now()) return true;
    setInvite(null);
    setExpired(true);
    return false;
  }

  async function copy(shown: Invite) {
    if (!stillValid(shown)) return;
    try {
      await Clipboard.setStringAsync(shown.code);
      setNotice({ text: t.invite.copied, tone: 'muted' });
      AccessibilityInfo.announceForAccessibility(t.invite.copied);
    } catch {
      setNotice({ text: t.invite.copyFailed, tone: 'error' });
    }
  }

  async function share(shown: Invite) {
    if (!stillValid(shown)) return;
    setNotice(undefined);
    try {
      await Share.share({ message: inviteMessage(group!.name, shown.code) });
    } catch {
      setNotice({ text: t.invite.shareFailed, tone: 'error' });
    }
  }

  return (
    <ModalFrame calm title={t.invite.to(group.name)} accent={group.name} onClose={closeModal}>
      {current ? (
        <>
          <Card style={{ alignItems: 'center' }}>
            <Message>{t.invite.code}</Message>
            <Text
              selectable
              accessibilityLabel={t.invite.codeLabel(current.code)}
              style={[typography.doseName, styles.code, { color: colors.text }]}>
              {/* In eights, to read aloud; joining ignores the spaces. */}
              {current.code.replace(/(.{8})(?=.)/g, '$1 ')}
            </Text>
            <Message>{t.invite.validUntil(formatExpiry(current.expiresAt))}</Message>
            <Message>
              {current.maxUses === 1
                ? t.invite.onePerson
                : t.invite.usesLeft(current.maxUses - current.uses)}
            </Message>
          </Card>
          {notice && <Message tone={notice.tone}>{notice.text}</Message>}
          <Button label={t.invite.share} onPress={() => share(current)} />
          <Button label={t.invite.copy} variant="secondary" onPress={() => copy(current)} />
        </>
      ) : (
        <>
          <Orb icon="person_add" />
          <Message>
            {expired ? t.invite.expired : t.invite.intro}
          </Message>
          {failed && <Message tone="error">{t.invite.failed}</Message>}
          <Button
            label={
              busy
                ? t.invite.creating
                : failed
                  ? t.common.tryAgain
                  : expired
                    ? t.invite.createNew
                    : t.invite.create
            }
            busy={busy}
            onPress={create}
          />
        </>
      )}

      <Overline>{t.invite.whatTheyCan}</Overline>
      <Card style={{ gap: spacing.sm }}>
        {(
          [
            ['check', t.invite.canSee],
            ['check', t.invite.canRemind],
            ['close', t.invite.cannotEdit],
          ] as const
        ).map(([icon, words]) => (
          <View key={words} style={[styles.point, { gap: spacing.sm }]}>
            <SymbolView
              name={{ android: icon }}
              size={20}
              tintColor={icon === 'check' ? colors.onTaken : colors.dangerText}
              importantForAccessibility="no-hide-descendants"
            />
            <Message style={styles.fill}>{words}</Message>
          </View>
        ))}
      </Card>
    </ModalFrame>
  );
}

const styles = StyleSheet.create({
  code: { textAlign: 'center', letterSpacing: 1 },
  point: { flexDirection: 'row', alignItems: 'flex-start' },
  fill: { flex: 1 },
});
