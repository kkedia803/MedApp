import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { onTint, tintOf } from '@/components/avatar';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { SlidePanel } from '@/components/sky/slide-panel';
import { CARD_MS } from '@/components/sky/timing';
import { useFocusOnOpen } from '@/components/use-focus-on-open';
import { useInsets } from '@/components/use-insets';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import { useAuth } from '@/features/auth/auth-provider';
import type { Dose } from '@/features/doses/doses-api';
import type { Group } from '@/features/groups/groups-api';
import { formatTime, timeIn } from '@/features/medicines/date-time';
import { Medicines } from '@/features/medicines/medicines';
import { useModalGroup } from '@/features/medicines/use-modal-group';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { AsNeededHero } from './as-needed-hero';
import { DayNotices, Done, firstTomorrow, HeroDose, HeroTitle, heroStyles, UndoLink } from './hero';
import { usePersonDay, type Viewer } from './use-person-day';

type Page = 'day' | 'medicines';

/** The card leaves for Family, wherever it was opened from. */
const toFamily = () => router.dismissTo('/group');

/**
 * Another member's day: a card over the Family screen, in their colour and under
 * their name, so that it is never taken for your own.
 */
export function PersonCardScreen() {
  const { memberId, groupId } = useLocalSearchParams<{ memberId: string; groupId?: string }>();
  const { group, pending } = useModalGroup(groupId);
  const { profile } = useAuth();
  const t = useStrings();
  const [view, setView] = useState<Page>('day');
  // Android Back steps back from their medicines before it closes the card.
  const back = useCallback(() => {
    if (view === 'day') return false;
    setView('day');
    return true;
  }, [view]);

  // Gone for a moment while signing out.
  if (!profile) return null;
  const viewer = { id: profile.id, name: profile.display_name, timezone: profile.timezone };

  return (
    <SlidePanel
      openMs={CARD_MS}
      closeMs={CARD_MS}
      onClose={toFamily}
      onBack={back}
      scrim={(close) => <Pressable accessible={false} style={styles.scrim} onPress={close} />}>
      {(close, drag) =>
        group ? (
          <Card
            key={`${group.id} ${memberId}`}
            group={group}
            viewer={viewer}
            memberId={memberId}
            view={view}
            setView={setView}
            close={close}
            drag={drag}
          />
        ) : (
          <Frame id={memberId} title={t.medicines.memberDetails} close={close} drag={drag}>
            <View style={styles.pad}>{pending ?? <Gone />}</View>
          </Frame>
        )
      }
    </SlidePanel>
  );
}

type FrameProps = {
  id: string;
  title: string;
  /** Their initial, once the name is known. */
  initial?: string;
  close: () => void;
  drag: object;
  children: ReactNode;
};

/** The card: their colour and name on top, a plain body below. */
function Frame({ id, title, initial, close, drag, children }: FrameProps) {
  const t = useStrings();
  const { colors, typography, radii } = useTheme();
  const insets = useInsets();
  const heading = useFocusOnOpen();

  return (
    <View
      accessibilityViewIsModal
      testID="person-card"
      style={[
        styles.card,
        {
          marginTop: insets.top + 56,
          backgroundColor: colors.sheet,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
        },
      ]}>
      <View {...drag} testID="person-header" style={[styles.header, { backgroundColor: tintOf(id) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.me.backToFamily} onPress={close} style={styles.back}>
          <SymbolView
            name={{ android: 'keyboard_arrow_down' }}
            size={22}
            tintColor={onTint}
            importantForAccessibility="no-hide-descendants"
          />
          <Text style={[typography.label, styles.ink]}>{t.me.backToFamily}</Text>
        </Pressable>
        <View style={styles.who}>
          {initial !== undefined && (
            <View style={styles.face} importantForAccessibility="no-hide-descendants">
              <Text allowFontScaling={false} style={[typography.button, styles.ink]}>
                {initial}
              </Text>
            </View>
          )}
          <Text ref={heading} accessibilityRole="header" style={[typography.heading, styles.ink, styles.title]}>
            {title}
          </Text>
        </View>
      </View>
      <View style={[styles.body, { paddingBottom: insets.bottom }]}>{children}</View>
    </View>
  );
}

function Gone() {
  const t = useStrings();
  return (
    <>
      <Message>{t.common.gone}</Message>
      <Button label={t.common.backToGroup} onPress={toFamily} />
    </>
  );
}

type CardProps = {
  group: Group;
  viewer: Viewer;
  memberId: string;
  view: Page;
  setView: (view: Page) => void;
  close: () => void;
  drag: object;
};

function Card({ group, viewer, memberId, view, setView, close, drag }: CardProps) {
  const t = useStrings();
  const focused = useScreenFocused();
  const day = usePersonDay(group, viewer, memberId, focused);
  const { data, failed, queued, refresh, now, member, today, hero, photos, recorder } = day;
  const reduced = useReducedMotion();
  const moving = focused && !reduced;
  // Your own day is the Me screen, not a card.
  const mine = memberId === viewer.id;
  if (mine) return <Redirect />;

  const title = member ? t.me.theirDay(member.name) : t.medicines.memberDetails;
  const shared = day.shared;
  const focus = hero.kind === 'dose' ? hero.dose : undefined;
  const undone = (dose: Dose) => {
    recorder.forget(dose.id);
    recorder.clearNotice();
  };
  const undo = day.undoable && day.undoable.id !== focus?.id && shared && (
    <UndoLink
      key={day.undoable.id}
      dose={day.undoable}
      {...shared}
      onUndone={() => undone(day.undoable!)}
    />
  );
  const medicines = member && (
    <MedicinesRow label={t.me.theirMedicines(member.name)} onPress={() => setView('medicines')} />
  );
  const openDay = () =>
    router.push({ pathname: '/day/[memberId]', params: { memberId, groupId: group.id } });
  const taken = today.filter((dose) => dose.status === 'taken').length;

  return (
    <Frame
      id={memberId}
      title={title}
      initial={member?.name.trim().charAt(0).toUpperCase()}
      close={close}
      drag={drag}>
      <View style={styles.fill} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
        {view === 'medicines' && member ? (
          <Medicines
            group={group}
            memberId={memberId}
            viewerId={viewer.id}
            moving={moving}
            back={{ label: t.me.theirDay(member.name), onPress: () => setView('day') }}
          />
        ) : (
          <ScrollView contentContainerStyle={[styles.pad, styles.grow]} keyboardShouldPersistTaps="handled">
            {member && (
              <Button
                label={today.length ? t.dose.takenToday(taken, today.length) : t.family.noDoses}
                variant="link"
                compact
                icon="chevron_right"
                onPress={openDay}
              />
            )}
            <DayNotices day={day} viewerZone={viewer.timezone} />
            {!data && !failed && <Message>{t.today.loading}</Message>}
            {!data && failed && (
              <>
                <Message tone="error">{t.today.loadFailed}</Message>
                <Button label={t.common.tryAgain} accessibilityLabel={t.today.loadAgain} onPress={refresh} />
              </>
            )}
            {data && !member && <Gone />}

            {shared && hero.kind === 'dose' && (
              <HeroDose
                key={hero.dose.id}
                dose={hero.dose}
                queuedAs={queued.get(hero.dose.id)}
                {...shared}
                record={(status, revision) =>
                  recorder.record(
                    { ...hero.dose, revision },
                    status,
                    t.dose.context(
                      shared.owner.name,
                      hero.dose.medicine,
                      formatTime(timeIn(shared.owner.timezone, hero.dose.scheduledAt)),
                    ),
                  )
                }
                onTake={() => recorder.accept()}
                viewerZone={viewer.timezone}
                photoUri={hero.dose.medicineId ? photos[hero.dose.medicineId] : undefined}
                arrival="next"
                moving={moving}
                above={medicines}
                undo={undo}
              />
            )}
            {member && hero.kind !== 'dose' && (
              <>
                <View style={styles.middle}>
                  {hero.kind === 'done' && data && (
                    <Done skipped={hero.skipped} tomorrow={firstTomorrow(data.doses, member, now)} />
                  )}
                  {hero.kind === 'quiet' && (
                    <View style={heroStyles.hero}>
                      <HeroTitle accent={t.today.quietAccent}>{t.today.quietTitle}</HeroTitle>
                      <Message style={heroStyles.centre}>{t.today.quiet}</Message>
                    </View>
                  )}
                  {hero.kind === 'as-needed' && shared && data && (
                    <AsNeededHero
                      key={hero.medicine.id}
                      medicine={hero.medicine}
                      owner={shared.owner}
                      members={data.members}
                      viewerId={viewer.id}
                      doses={data.doses}
                      now={now}
                      onChanged={refresh}
                      photoUri={photos[hero.medicine.id]}
                      moving={moving}
                    />
                  )}
                </View>
                {medicines}
                {undo}
              </>
            )}
          </ScrollView>
        )}
      </View>
    </Frame>
  );
}

function Redirect() {
  useFocusEffect(useCallback(() => router.dismissTo('/today'), []));
  return null;
}

/** The way into their medicines, inside the card. */
function MedicinesRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, typography, radii, minTouchTarget } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, { minHeight: minTouchTarget + 4, borderRadius: radii.control, backgroundColor: colors.soft }]}>
      <SymbolView
        name={{ android: 'medication' }}
        size={20}
        tintColor={colors.text}
        importantForAccessibility="no-hide-descendants"
      />
      <Text style={[typography.label, styles.fill, { color: colors.text }]}>{label}</Text>
      <SymbolView
        name={{ android: 'chevron_right' }}
        size={20}
        tintColor={colors.text}
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(16,14,31,0.55)' },
  card: { flex: 1, overflow: 'hidden' },
  header: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 14 },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  face: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: onTint,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ink: { color: onTint },
  title: { flexShrink: 1 },
  body: { flex: 1 },
  fill: { flex: 1 },
  pad: { paddingHorizontal: 22, paddingVertical: 12, gap: 8 },
  grow: { flexGrow: 1 },
  middle: { flexGrow: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
});
