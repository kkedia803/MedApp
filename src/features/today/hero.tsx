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
import Animated, { FadeInDown } from 'react-native-reanimated';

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
import { MedicineArt } from '@/features/medicines/medicine-art';
import { canSnoozeDose, snoozeDose } from '@/features/reminders/engine';
import { formatReminderTime } from '@/features/reminders/notifications';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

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
  delay?: number;
  moving: boolean;
  artRef?: ArtRef;
};

/** The medicine floating in the middle of the sky. */
export function HeroArt({ dose, photoUri, arrival, delay, moving, artRef }: ArtProps) {
  const size = useArtSize();
  return (
    <View ref={artRef} collapsable={false}>
      <Arrive how={moving ? arrival : 'none'} delay={delay}>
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
  delay: number;
  moving: boolean;
  artRef: ArtRef;
  /** Just before anything that may record the dose, while its picture is still there. */
  onPressRecord: () => void;
  /** Shown as the quiet link when this dose has nothing of its own to offer there. */
  undo?: ReactNode;
  /** While the last pill is still flying, and this dose's buttons are not yet in view. */
  holding: boolean;
};

/** The dose the screen is about, with the one main thing to do about it. Key it by dose. */
export function HeroDose(props: HeroDoseProps) {
  const t = useStrings();
  const { typography, colors } = useTheme();
  const { owner, viewerZone, photoUri, arrival, delay, moving, artRef, onPressRecord, undo } = props;
  const actions = useDoseActions(props);
  const { dose, own, queuedAs, confirming, saving, problem, time, clock, context, tooEarly } = actions;
  const [sheet, setSheet] = useState<'not-now' | 'others' | null>(null);
  const [snoozable, setSnoozable] = useState(false);

  const missed = dose.status === 'missed';
  const food = foodNote(dose.food);
  const detail = `${dose.doseText}${food ? ` · ${food}` : ''}`;
  // Another person's clock is said by the zone's name.
  const zone = owner.timezone === viewerZone ? null : owner.timezone;
  const when = zone ? `${time} · ${zone}` : time;
  const say = (index: number) => (moving ? FadeInDown.delay(delay + index * 60) : undefined);

  const choose = (status: 'taken' | 'skipped') => {
    onPressRecord();
    actions.choose(status);
  };
  const nudge = () =>
    router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } });
  const notNow = () => {
    setSnoozable(false);
    setSheet('not-now');
    canSnoozeDose(dose, props.viewerId).then(setSnoozable, () => {});
  };
  const snooze = () => {
    setSheet(null);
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

  const main = (label: string, press: () => void, extra: { a11y?: string; icon?: 'check' | 'notifications' } = {}) => (
    <Squash moving={moving}>
      <Button
        big
        label={saving ? t.common.saving : label}
        accessibilityLabel={extra.a11y}
        icon={extra.icon}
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

  let button: ReactNode = null;
  let link: ReactNode = null;
  if (queuedAs) {
    button = main(t.dose.sendNow, actions.sendNow, { a11y: t.dose.sendNowLabel(context) });
    link = (
      <QuietLink
        label={t.common.undo}
        accessibilityLabel={t.dose.undoUnsentLabel(queuedAs, context)}
        disabled={saving}
        onPress={actions.withdraw}
      />
    );
  } else if (own) {
    button = tooEarly
      ? early
      : main(t.dose.taken, () => choose('taken'), { a11y: t.dose.takenLabel(context), icon: 'check' });
    if (!tooEarly) {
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
  } else if (missed) {
    button = main(t.family.remind(owner.name), nudge, {
      a11y: t.dose.nudgeAbout(owner.name, dose.medicine, time),
      icon: 'notifications',
    });
    link = (
      <QuietLink
        label={t.me.markTaken}
        accessibilityLabel={t.dose.takenLabel(context)}
        disabled={saving}
        onPress={() => choose('taken')}
      />
    );
  } else {
    button = tooEarly
      ? early
      : main(t.me.markTaken, () => choose('taken'), { a11y: t.dose.takenLabel(context), icon: 'check' });
    link = (
      <QuietLink
        label={tooEarly ? t.family.remind(owner.name) : t.me.skipOrRemind(owner.name)}
        disabled={saving}
        onPress={tooEarly ? nudge : () => setSheet('others')}
      />
    );
  }

  return (
    <View style={styles.hero}>
      <HeroArt
        dose={dose}
        photoUri={photoUri}
        arrival={arrival}
        delay={delay}
        moving={moving}
        artRef={artRef}
      />
      <Animated.View
        entering={say(0)}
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
      </Animated.View>

      {/* A second tap meant for the dose before must not record this one unseen. */}
      <Animated.View
        entering={say(1)}
        pointerEvents={props.holding ? 'none' : 'auto'}
        style={styles.actions}>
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
        {!confirming && button}
        {!confirming && (link ?? undo)}
      </Animated.View>

      <ConfirmRecord actions={actions} owner={owner} />

      {sheet === 'not-now' && (
        <Sheet onClose={() => setSheet(null)}>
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
              setSheet(null);
              choose('skipped');
            }}
          />
          <Button label={t.common.cancel} variant="link" compact onPress={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet === 'others' && (
        <Sheet onClose={() => setSheet(null)}>
          <Title size="heading">{t.me.skipOrRemind(owner.name)}</Title>
          <Button
            label={t.me.skipThis}
            accessibilityLabel={t.dose.skipLabel(context)}
            variant="secondary"
            onPress={() => {
              setSheet(null);
              choose('skipped');
            }}
          />
          <Button
            label={t.family.remind(owner.name)}
            accessibilityLabel={t.dose.nudgeAbout(owner.name, dose.medicine, time)}
            icon="notifications"
            onPress={() => {
              setSheet(null);
              nudge();
            }}
          />
          <Button label={t.common.cancel} variant="link" compact onPress={() => setSheet(null)} />
        </Sheet>
      )}
    </View>
  );
}

export const heroStyles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 4 },
  words: { alignSelf: 'stretch', alignItems: 'center', gap: 6 },
  actions: { alignSelf: 'stretch', gap: 2, marginTop: 8 },
  centre: { textAlign: 'center' },
});

const styles = StyleSheet.create({
  ...heroStyles,
  line: { textAlign: 'center', fontSize: 18 },
  bold: { fontWeight: '700' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  notice: { gap: 8, paddingVertical: 12 },
  early: { paddingVertical: 14, alignItems: 'center' },
});
