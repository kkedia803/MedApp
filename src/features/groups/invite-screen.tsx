import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { AccessibilityInfo, Share, Text } from 'react-native';

import { Button } from '@/components/button';
import { GradientCard } from '@/components/gradient-card';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Orb } from '@/components/orb';
import { language, useStrings } from '@/i18n';
import { onHero } from '@/theme';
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
  const { activeGroup, reload } = useGroups();
  const { typography } = useTheme();
  const [invite, setInvite] = useState<(Invite & { groupId: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'muted' | 'error' }>();

  if (!activeGroup) {
    return (
      <ModalFrame title={t.invite.title} onClose={closeModal}>
        <Message>{t.common.gone}</Message>
        <Button label={t.common.backToGroup} onPress={closeModal} />
      </ModalFrame>
    );
  }
  const group = activeGroup;
  const current = invite?.groupId === group.id ? invite : null;

  async function create() {
    setBusy(true);
    setFailed(false);
    setExpired(false);
    setNotice(undefined);
    try {
      setInvite({ ...(await createInvite(group.id)), groupId: group.id });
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
      await Share.share({ message: inviteMessage(group.name, shown.code) });
    } catch {
      setNotice({ text: t.invite.shareFailed, tone: 'error' });
    }
  }

  return (
    <ModalFrame title={t.invite.to(group.name)} accent={group.name} onClose={closeModal}>
      {current ? (
        <>
          <GradientCard style={{ alignItems: 'center' }}>
            <Message style={{ color: onHero }}>{t.invite.code}</Message>
            <Text selectable style={[typography.title, { color: onHero, textAlign: 'center' }]}>
              {current.code}
            </Text>
            <Message style={{ color: onHero }}>{t.invite.validUntil(formatExpiry(current.expiresAt))}</Message>
            <Message style={{ color: onHero }}>
              {current.maxUses === 1
                ? t.invite.onePerson
                : t.invite.usesLeft(current.maxUses - current.uses)}
            </Message>
          </GradientCard>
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
    </ModalFrame>
  );
}
