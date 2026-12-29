import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, AppState, Linking, StyleSheet, View } from 'react-native';

import { useSideBySide } from '@/components/use-large-text';
import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { PillArt } from '@/components/pill-art';
import { SectionHeading } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import { isOpen } from '@/features/doses/dose-rules';
import { watchDoses } from '@/features/doses/live-doses';
import { StatusBadge } from '@/features/doses/status-badge';
import { useNow } from '@/features/doses/use-doses';
import { closeModal } from '@/features/groups/close-modal';
import { SentTick } from '@/features/nudges/sent-tick';
import { formatDate, formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { useLoad } from '@/features/medicines/use-load';

import {
  fetchNudgeData,
  type NudgeData,
  PUSH_LIMIT_MS,
  recordWhatsApp,
  sendPushNudge,
} from './nudge-api';
import { whatsAppLink } from './whatsapp';

export function NudgeScreen() {
  const { doseId } = useLocalSearchParams<{ doseId: string }>();
  const { profile } = useAuth();
  // Gone for a moment while signing out.
  if (!profile) return null;
  return (
    <Sheet
      key={doseId}
      doseId={doseId}
      viewerId={profile.id}
      viewerName={profile.display_name ?? ''}
      timezone={profile.timezone}
    />
  );
}

type Props = { doseId: string; viewerId: string; viewerName: string; timezone: string };

function Sheet({ doseId, viewerId, viewerName, timezone }: Props) {
  const t = useStrings();
  const load = useCallback(
    () => fetchNudgeData(doseId, { id: viewerId, name: viewerName, timezone }),
    [doseId, viewerId, viewerName, timezone],
  );
  const { data, failed, reload } = useLoad(load);
  const ownerId = data?.dose.userId;

  // Again on each return, as from WhatsApp.
  useFocusEffect(
    useCallback(() => {
      reload();
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'active') reload();
      });
      return () => appState.remove();
    }, [reload]),
  );
  // And as soon as anyone records the dose.
  useFocusEffect(
    useCallback(() => {
      if (ownerId) return watchDoses([ownerId], reload, () => {});
    }, [ownerId, reload]),
  );

  const nudgeable = data && data.dose.userId !== viewerId;

  return (
    <ModalFrame
      title={nudgeable ? t.nudge.titleTo(data.to.name) : t.nudge.title}
      accent={nudgeable ? data.to.name : undefined}
      subtitle={t.nudge.subtitle}
      onClose={() => closeModal('/today')}>
      {failed && (
        <>
          <Message tone="error">{t.nudge.loadFailed}</Message>
          <Button label={t.common.tryAgain} onPress={reload} />
        </>
      )}
      {data === undefined && !failed && <Message>{t.nudge.checking}</Message>}
      {data !== undefined && !nudgeable && (
        <>
          <Message>
            {data ? t.nudge.ownDose : t.common.gone}
          </Message>
          <Button label={t.common.backToGroup} onPress={() => router.dismissTo('/group')} />
        </>
      )}
      {nudgeable && (
        <Channels
          data={data}
          viewer={{ id: viewerId, name: viewerName }}
          timezone={timezone}
          reload={reload}
        />
      )}
    </ModalFrame>
  );
}

type ChannelsProps = {
  data: NudgeData;
  viewer: { id: string; name: string };
  timezone: string;
  reload: () => Promise<void>;
};

type Note = { text: string; error?: boolean; retry?: boolean; sent?: boolean };

function Channels({ data, viewer, timezone, reload }: ChannelsProps) {
  const side = useSideBySide();
  const { dose, to, history } = data;
  const t = useStrings();
  const now = useNow(5_000);
  const [sending, setSending] = useState(false);
  const [opening, setOpening] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  /** From the server, which may know of a nudge the history here does not. */
  const [serverNext, setServerNext] = useState(0);

  const lastPush = history.find((nudge) => nudge.channel === 'push');
  const nextAt = Math.max(serverNext, lastPush ? lastPush.at + PUSH_LIMIT_MS : 0);
  const limited = nextAt > now;
  const open = isOpen(dose.status);
  const time = (at: number) => formatTime(timeIn(timezone, at));

  function say(next: Note) {
    setNote(next);
    if (!next.error) AccessibilityInfo.announceForAccessibility(next.text);
  }

  async function push() {
    setSending(true);
    setNote(null);
    try {
      const outcome = await sendPushNudge(dose.id);
      if (outcome.result === 'sent') {
        setServerNext(Date.now() + PUSH_LIMIT_MS);
        say({ text: t.nudge.sentAt(time(Date.now())), sent: true });
      } else if (outcome.result === 'limited') {
        setServerNext(outcome.nextAt);
      } else if (outcome.result === 'no-device') {
        say({ text: t.nudge.noDevice(to.name) });
      } else {
        say({ text: t.nudge.closed });
      }
      await reload();
    } catch {
      say({ text: t.nudge.failed, error: true, retry: true });
    }
    setSending(false);
  }

  async function openWhatsApp(phone: string) {
    setOpening(true);
    setNote(null);
    try {
      await Linking.openURL(whatsAppLink(phone));
    } catch {
      say({ text: t.nudge.noWhatsApp, error: true });
      setOpening(false);
      return;
    }
    try {
      await recordWhatsApp(dose.id, dose.userId);
      await reload();
    } catch {
      say({ text: t.nudge.historyFailed, error: true });
    }
    setOpening(false);
  }

  // Rounded up, so that the minute shown has really been reached.
  const next = time(Math.ceil(nextAt / 60_000) * 60_000);

  return (
    <>
      <Card>
        <View style={[styles.dose, side.row]}>
          <PillArt shape={dose.shape} colour={dose.colour} />
          <View style={[styles.fill, side.words]}>
            <Message>{`${dose.medicine} · ${formatTime(timeIn(to.timezone, dose.scheduledAt))}`}</Message>
            {to.timezone !== timezone && (
              <Message tone="muted">{t.nudge.theirTime(to.name, to.timezone)}</Message>
            )}
          </View>
          <StatusBadge status={dose.status} />
        </View>
      </Card>
      {open && (
        <Card>
          <Message tone="muted">{t.nudge.willSee(to.name)}</Message>
          <Message>{t.nudge.pushTitle}</Message>
          <Message>{t.nudge.pushBody}</Message>
          {to.phone && (
            <>
              <Message tone="muted">{t.nudge.draft}</Message>
              <Message>{t.nudge.whatsappText}</Message>
            </>
          )}
        </Card>
      )}

      {note?.sent && <SentTick from={viewer} to={{ id: dose.userId, name: to.name }} />}
      {note && <Message tone={note.error ? 'error' : 'text'}>{note.text}</Message>}

      {!open && (
        <>
          <Message>{t.nudge.nowStatus(dose.status)}</Message>
          <Button label={t.common.done} onPress={() => closeModal('/today')} />
        </>
      )}
      {open && (
        <>
          <Button
            label={sending ? t.nudge.sending : note?.retry ? t.common.tryAgain : t.nudge.send}
            busy={sending}
            disabled={limited}
            onPress={push}
          />
          {limited && <Message tone="muted">{t.nudge.againAt(next)}</Message>}
          {to.phone ? (
            <>
              <Button
                label={t.nudge.openWhatsApp}
                variant="secondary"
                busy={opening}
                onPress={() => openWhatsApp(to.phone!)}
              />
              <Message tone="muted">{t.nudge.review}</Message>
              <Message tone="muted">{t.nudge.webPage}</Message>
            </>
          ) : (
            <Message tone="muted">{t.nudge.noPhone(to.name)}</Message>
          )}
        </>
      )}

      <SectionHeading>{t.nudge.recent}</SectionHeading>
      {history.length === 0 && <Message>{t.nudge.none}</Message>}
      {history.map((nudge) => (
        <Message key={nudge.id} tone="muted">
          {[
            nudge.from ?? t.nudge.former,
            nudge.channel === 'push' ? t.nudge.app : t.nudge.whatsapp,
            `${formatDate(todayIn(timezone, new Date(nudge.at)))}, ${time(nudge.at)}`,
          ].join(' · ')}
        </Message>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  dose: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
});
