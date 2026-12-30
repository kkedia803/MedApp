import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, type RefObject, useState } from 'react';
import {
  AccessibilityInfo,
  type HostInstance,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { Sheet } from '@/components/sheet';
import { Arrive, type Arrival, Drift, Squash } from '@/components/sky/motion';
import { Title } from '@/components/title';
import { useLargeText } from '@/components/use-large-text';
import { ConfirmRecord } from '@/features/doses/confirm-record';
import { type DoseActionInput, useDoseActions } from '@/features/doses/dose-actions';
import { EARLY_MS } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { statusLabel } from '@/features/doses/status-badge';
import { foodNote } from '@/features/medicines/look';
import { formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { MedicineArt } from '@/features/medicines/medicine-art';
import { addDays } from '@/features/medicines/repeat';
import type { Member } from '@/features/groups/groups-api';
import { canSnoozeDose, snoozeDose } from '@/features/reminders/engine';
import { formatReminderTime } from '@/features/reminders/notifications';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import type { PersonDayData } from './use-person-day';

/** The picture: smaller on a short phone or with large text. */
export function useArtSize() {
  const { height } = useWindowDimensions();
  return useLargeText() ? 120 : height < 720 ? 96 : 180;
}

export type ArtRef = RefObject<HostInstance | null>;

type ArtProps = {
  dose: Pick<Dose, 'shape' | 'colour'>;
  photoUri?: string;
  arrival: Arrival;
  moving: boolean;
  artRef?: ArtRef;
};

/** The medicine floating in the middle. */
export function HeroArt({ dose, photoUri, arrival, moving, artRef }: ArtProps) {
  const size = useArtSize();
  return (
    <View ref={artRef} collapsable={false}>
      <Arrive how={moving ? arrival : 'none'}>
        <Drift moving={moving}>
          <MedicineArt shape={dose.shape} colour={dose.colour} photoUri={photoUri} size={size} />
        </Drift>
      </Arrive>
    </View>
  );
}

/** The big serif line under the picture, or on its own. */
export function HeroTitle({ children, accent }: { children: string; accent?: string }) {
  const { typography } = useTheme();
  // A short phone keeps the button and the link under it in view.
  const short = useWindowDimensions().height < 720;
  return (
    <Title accent={accent} style={[short ? typography.title : typography.hero, styles.centre]}>
      {children}
    </Title>
  );
}

/** A text link under the main button: no card behind it. */
export function QuietLink(props: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  back?: boolean;
}) {
  const { colors, typography, minTouchTarget } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{ disabled: !!props.disabled }}
      disabled={props.disabled}
      onPress={() => props.onPress()}
      style={[styles.link, { minHeight: minTouchTarget }]}>
      {props.back && (
        <SymbolView
          name={{ android: 'arrow_back' }}
          size={18}
          tintColor={colors.text}
          importantForAccessibility="no-hide-descendants"
        />
      )}
      <Text style={[typography.label, styles.centre, { color: colors.text }]}>{props.label}</Text>
    </Pressable>
  );
}

/** A failure above the button, on a card so that it reads over any sky. */
export function Notice({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <Card style={styles.notice}>
      <Message tone="error">{message}</Message>
      {children}
    </Card>
  );
}

/** Takes back the record just made, from under the hero. Key it by dose. */
export function UndoLink(props: DoseActionInput) {
  const t = useStrings();
  const actions = useDoseActions(props);
  const { dose, problem, saving } = actions;

  return (
    <>
      {problem && (
        <Notice message={problem.message}>
          {problem.retry?.revision === dose.revision && (
            <Button
              label={t.common.tryAgain}
              accessibilityLabel={t.dose.tryAgainFor(actions.context)}
              variant="secondary"
              compact
              disabled={saving}
              onPress={problem.retry.run}
            />
          )}
        </Notice>
      )}
      {actions.undo === 'own' && (
        <QuietLink
          back
          label={saving ? t.common.saving : t.me.undoNamed(dose.medicine)}
          accessibilityLabel={t.dose.undoLabel(dose.status, actions.context)}
          disabled={saving}
          onPress={() => actions.undoRecord()}
        />
      )}
    </>
  );
}

type HeroDoseProps = DoseActionInput & {
  viewerZone: string;
  photoUri?: string;
  arrival: Arrival;
  moving: boolean;
  artRef?: ArtRef;
  /** A Taken or Skip is about to be recorded; false to ignore it, as a double tap. */
  onTake: (status: 'taken' | 'skipped') => boolean;
  /** Between the dose and the buttons: on another person's card, the way to their medicines. */
  above?: ReactNode;
  /** Shown as the quiet link when this dose has nothing of its own to offer there. */
  undo?: ReactNode;
};

/** The dose the screen is about, with what can be done about it. Key it by dose. */
export function HeroDose(props: HeroDoseProps) {
  const t = useStrings();
  const { typography, colors } = useTheme();
  const { owner, viewerZone, photoUri, arrival, moving, artRef, onTake, above, undo } = props;
  const actions = useDoseActions(props);
  const { dose, own, queuedAs, confirming, saving, problem, time, clock, context, tooEarly } = actions;
  const { canEdit } = actions;
  const [notNowOpen, setNotNowOpen] = useState(false);
  const [snoozable, setSnoozable] = useState(false);

  const missed = dose.status === 'missed';
  const food = foodNote(dose.food);
  const detail = `${dose.doseText}${food ? ` · ${food}` : ''}`;
  // Another person's clock is said by the zone's name.
  const zone = owner.timezone === viewerZone ? null : owner.timezone;
  const when = zone ? `${time} · ${zone}` : time;

  const choose = (status: 'taken' | 'skipped') => {
    if (onTake(status)) actions.choose(status);
  };
  const nudge = () =>
    router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } });
  const notNow = () => {
    setSnoozable(false);
    setNotNowOpen(true);
    canSnoozeDose(dose, props.viewerId).then(setSnoozable, () => {});
  };
  const snooze = () => {
    setNotNowOpen(false);
    snoozeDose(dose, props.viewerId).then(
      (until) => {
        if (until !== null) {
          AccessibilityInfo.announceForAccessibility(
            t.notifications.movedTo(formatReminderTime(until)),
          );
        }
      },
      () => {},
    );
  };

  const main = (label: string, press: () => void, a11y: string, icon?: 'check') => (
    <Squash moving={moving}>
      <Button
        big
        label={saving ? t.common.saving : label}
        accessibilityLabel={a11y}
        icon={icon}
        busy={saving}
        onPress={press}
      />
    </Squash>
  );
  const early = (
    <Card style={styles.early}>
      <Message style={[typography.label, styles.centre]}>
        {t.dose.tooEarly(clock(dose.scheduledAt - EARLY_MS))}
      </Message>
    </Card>
  );
  const remind = !own && (
    <Button
      label={t.family.remind(owner.name)}
      accessibilityLabel={t.dose.nudgeAbout(owner.name, dose.medicine, time)}
      variant="secondary"
      icon="notifications"
      onPress={nudge}
    />
  );

  let button: ReactNode;
  let link: ReactNode = null;
  if (queuedAs) {
    button = main(t.dose.sendNow, actions.sendNow, t.dose.sendNowLabel(context));
    link = (
      <QuietLink
        label={t.common.undo}
        accessibilityLabel={t.dose.undoUnsentLabel(queuedAs, context)}
        disabled={saving}
        onPress={actions.withdraw}
      />
    );
  } else if (!canEdit) {
    button = null;
  } else if (tooEarly) {
    button = early;
  } else {
    button = main(
      own ? t.dose.taken : t.me.markTakenFor(owner.name),
      () => choose('taken'),
      t.dose.takenLabel(context),
      'check',
    );
    if (own) {
      link = missed ? (
        <QuietLink
          label={t.me.skipThis}
          accessibilityLabel={t.dose.skipLabel(context)}
          disabled={saving}
          onPress={() => choose('skipped')}
        />
      ) : (
        <QuietLink label={t.me.notNow} disabled={saving} onPress={notNow} />
      );
    }
  }

  return (
    <View style={[styles.hero, !own && styles.fill]}>
      <View style={[styles.middle, !own && styles.fill]}>
        <HeroArt
          dose={dose}
          photoUri={photoUri}
          arrival={arrival}
          moving={moving}
          artRef={artRef}
        />
        <View
          accessible
          accessibilityLabel={`${statusLabel(dose.status)}, ${time} · ${dose.medicine} · ${detail}`}
          style={styles.words}>
          <HeroTitle>{dose.medicine}</HeroTitle>
          {missed ? (
            <Text style={[typography.body, styles.line, { color: colors.text }]}>
              <Text style={styles.bold}>{t.status.missed}</Text>
              {` · ${t.me.wasDue(when)} · ${dose.doseText}`}
            </Text>
          ) : (
            <Message style={styles.line}>{`${detail} · ${when}`}</Message>
          )}
        </View>
      </View>

      <View style={styles.actions}>
        {queuedAs && (
          <Card>
            <Message>{t.dose.queued(queuedAs)}</Message>
          </Card>
        )}
        {problem && (
          <Notice message={problem.message}>
            {problem.retry?.revision === dose.revision && (
              <Button
                label={t.common.tryAgain}
                accessibilityLabel={t.dose.tryAgainFor(context)}
                variant="secondary"
                compact
                disabled={saving}
                onPress={problem.retry.run}
              />
            )}
          </Notice>
        )}
        {above}
        {!confirming && button}
        {!own && remind}
        {!confirming && (link ?? undo)}
      </View>

      <ConfirmRecord actions={actions} owner={owner} />

      {notNowOpen && (
        <Sheet onClose={() => setNotNowOpen(false)}>
          <Title size="heading" accent={t.me.notNowAccent}>
            {t.me.notNowTitle(dose.medicine)}
          </Title>
          <Message>{t.me.notNowBody(time)}</Message>
          {snoozable && <Button big label={t.me.remindIn10} icon="notifications" onPress={snooze} />}
          <Button
            label={t.me.skipThis}
            accessibilityLabel={t.dose.skipLabel(context)}
            variant="quiet"
            onPress={() => {
              setNotNowOpen(false);
              choose('skipped');
            }}
          />
          <Button label={t.common.cancel} variant="link" compact onPress={() => setNotNowOpen(false)} />
        </Sheet>
      )}
    </View>
  );
}

/** Everything recorded for the day. */
export function Done(props: { skipped: boolean; tomorrow?: string; children?: ReactNode }) {
  const t = useStrings();
  const { skipped, tomorrow, children } = props;
  return (
    <View style={styles.hero}>
      <HeroTitle accent={skipped ? t.me.allRecordedAccent : t.me.allDoneAccent}>
        {skipped ? t.me.allRecorded : t.me.allDone}
      </HeroTitle>
      {tomorrow && <Message style={styles.centre}>{t.me.seeYou(tomorrow)}</Message>}
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

/** What is wrong above the hero: out of date, unreadable medicines, or the last tap. */
export function DayNotices({ day, viewerZone }: { day: PersonDayData; viewerZone: string }) {
  const t = useStrings();
  const { data, paused, reconnect, medicinesFailed, reloadMedicines, recorder, today } = day;
  const { notice } = recorder;
  const retry = notice?.retry;
  // Offered only while the dose is as it was when tapped.
  const again = retry && today.some((dose) => dose.id === retry.doseId && dose.revision === retry.revision);

  return (
    <>
      {paused && data && (
        <Card>
          <Message tone="error">{t.today.paused(formatTime(timeIn(viewerZone, data.loadedAt)))}</Message>
          <Button label={t.today.reconnect} variant="quiet" compact onPress={reconnect} />
        </Card>
      )}
      {medicinesFailed && (
        <Card>
          <Message tone="error">{t.medicines.loadFailed}</Message>
          <Button label={t.common.tryAgain} variant="secondary" compact onPress={reloadMedicines} />
        </Card>
      )}
      {notice && (
        <Notice message={notice.message}>
          {retry && again && (
            <Button
              label={t.common.tryAgain}
              accessibilityLabel={t.dose.tryAgainFor(retry.context)}
              variant="secondary"
              compact
              onPress={retry.run}
            />
          )}
        </Notice>
      )}
    </>
  );
}

/** The earliest dose of tomorrow, on that person's clock. */
export function firstTomorrow(doses: Dose[], member: Member, now: number): string | undefined {
  const tomorrow = addDays(todayIn(member.timezone, new Date(now)), 1);
  const [first] = doses
    .filter(
      (dose) =>
        dose.userId === member.userId &&
        !dose.asNeeded &&
        todayIn(member.timezone, new Date(dose.scheduledAt)) === tomorrow,
    )
    .sort((a, b) => a.scheduledAt - b.scheduledAt);
  return first && formatTime(timeIn(member.timezone, first.scheduledAt));
}

export const heroStyles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 4 },
  words: { alignSelf: 'stretch', alignItems: 'center', gap: 6 },
  actions: { alignSelf: 'stretch', gap: 2, marginTop: 8 },
  centre: { textAlign: 'center' },
});

const styles = StyleSheet.create({
  ...heroStyles,
  fill: { flexGrow: 1, alignSelf: 'stretch' },
  middle: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 4 },
  line: { textAlign: 'center', fontSize: 18 },
  bold: { fontWeight: '700' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  notice: { gap: 8, paddingVertical: 12 },
  early: { paddingVertical: 14, alignItems: 'center' },
});
