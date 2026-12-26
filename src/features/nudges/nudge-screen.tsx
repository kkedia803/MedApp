import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, AppState, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { PillArt } from '@/components/pill-art';
import { SectionHeading } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import { isOpen } from '@/features/doses/dose-rules';
import { watchGroupDoses } from '@/features/doses/live-doses';
import { StatusBadge, statusLabel } from '@/features/doses/status-badge';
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
import { WHATSAPP_TEXT, whatsAppLink } from './whatsapp';

export function NudgeScreen() {
  const { doseId } = useLocalSearchParams<{ doseId: string }>();
  const { profile } = useAuth();
  // Gone for a moment while signing out.
  if (!profile) return null;
  return <Sheet key={doseId} doseId={doseId} viewerId={profile.id} timezone={profile.timezone} />;
}

type Props = { doseId: string; viewerId: string; timezone: string };

function Sheet({ doseId, viewerId, timezone }: Props) {
  const load = useCallback(() => fetchNudgeData(doseId), [doseId]);
  const { data, failed, reload } = useLoad(load);
  const groupId = data?.dose.groupId;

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
      if (groupId) return watchGroupDoses(groupId, reload, () => {});
    }, [groupId, reload]),
  );

  const nudgeable = data && data.dose.userId !== viewerId;

  return (
    <ModalFrame
      title={nudgeable ? `Nudge ${data.to.name}` : 'Nudge'}
      accent={nudgeable ? data.to.name : undefined}
      subtitle="A kind reminder, with no medicine names"
      onClose={() => closeModal('/today')}>
      {failed && (
        <>
          <Message tone="error">{"Couldn't load this dose."}</Message>
          <Button label="Try again" onPress={reload} />
        </>
      )}
      {data === undefined && !failed && <Message>Checking dose…</Message>}
      {data !== undefined && !nudgeable && (
        <>
          <Message>
            {data
              ? "This is your own dose, so there's nobody to nudge."
              : 'This item is no longer available.'}
          </Message>
          <Button label="Back to Group" onPress={() => router.dismissTo('/group')} />
        </>
      )}
      {nudgeable && <Channels data={data} timezone={timezone} reload={reload} />}
    </ModalFrame>
  );
}

type ChannelsProps = { data: NudgeData; timezone: string; reload: () => Promise<void> };

type Note = { text: string; error?: boolean; retry?: boolean; sent?: boolean };

function Channels({ data, timezone, reload }: ChannelsProps) {
  const { dose, to, history } = data;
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
        say({ text: `Nudge sent at ${time(Date.now())}.`, sent: true });
      } else if (outcome.result === 'limited') {
        setServerNext(outcome.nextAt);
      } else if (outcome.result === 'no-device') {
        say({ text: `${to.name}'s phone can't get app nudges yet.` });
      } else {
        say({ text: "This dose can't be nudged any more." });
      }
      await reload();
    } catch {
      say({ text: "Couldn't send the nudge.", error: true, retry: true });
    }
    setSending(false);
  }

  async function openWhatsApp(phone: string) {
    setOpening(true);
    setNote(null);
    try {
      await Linking.openURL(whatsAppLink(phone));
    } catch {
      say({ text: "Couldn't open WhatsApp.", error: true });
      setOpening(false);
      return;
    }
    try {
      await recordWhatsApp(dose.id, dose.userId);
      await reload();
    } catch {
      say({ text: "Couldn't add this to the nudge history.", error: true });
    }
    setOpening(false);
  }

  // Rounded up, so that the minute shown has really been reached.
  const next = time(Math.ceil(nextAt / 60_000) * 60_000);

  return (
    <>
      <Card>
        <View style={styles.dose}>
          <PillArt shape={dose.shape} colour={dose.colour} />
          <View style={styles.fill}>
            <Message>{`${dose.medicine} · ${formatTime(timeIn(to.timezone, dose.scheduledAt))}`}</Message>
            {to.timezone !== timezone && (
              <Message tone="muted">{`${to.name}'s time, ${to.timezone}`}</Message>
            )}
          </View>
          <StatusBadge status={dose.status} />
        </View>
      </Card>
      {open && (
        <Card>
          <Message tone="muted">{`In the app, ${to.name} will see`}</Message>
          <Message>Dose nudge</Message>
          <Message>Someone in your group nudged you to check a dose.</Message>
          {to.phone && (
            <>
              <Message tone="muted">On WhatsApp, your draft says</Message>
              <Message>{WHATSAPP_TEXT}</Message>
            </>
          )}
        </Card>
      )}

      {note?.sent && <SentTick />}
      {note && <Message tone={note.error ? 'error' : 'text'}>{note.text}</Message>}

      {!open && (
        <>
          <Message>{`This dose is now ${statusLabel(dose.status).toLowerCase()}.`}</Message>
          <Button label="Done" onPress={() => closeModal('/today')} />
        </>
      )}
      {open && (
        <>
          <Button
            label={sending ? 'Sending nudge…' : note?.retry ? 'Try again' : 'Send app nudge'}
            busy={sending}
            disabled={limited}
            onPress={push}
          />
          {limited && <Message tone="muted">{`You can send another app nudge at ${next}.`}</Message>}
          {to.phone ? (
            <>
              <Button
                label="Open WhatsApp"
                variant="secondary"
                busy={opening}
                onPress={() => openWhatsApp(to.phone!)}
              />
              <Message tone="muted">You review the message in WhatsApp and tap Send.</Message>
              <Message tone="muted">Without WhatsApp, a web page opens instead.</Message>
            </>
          ) : (
            <Message tone="muted">{`${to.name} hasn't added a WhatsApp number.`}</Message>
          )}
        </>
      )}

      <SectionHeading>Recent nudges</SectionHeading>
      {history.length === 0 && <Message>No nudges for this dose yet.</Message>}
      {history.map((nudge) => (
        <Message key={nudge.id} tone="muted">
          {[
            nudge.from ?? 'A former member',
            nudge.channel === 'push' ? 'App nudge' : 'Opened WhatsApp',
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
