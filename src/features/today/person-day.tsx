import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { type HostInstance, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { Message } from '@/components/message';
import { Shimmer } from '@/components/motion';
import { Flight, type FlightPlan, type Point } from '@/components/sky/flight';
import { HillTabs, type Place, useTabsRoom } from '@/components/sky/hill-tabs';
import { MedicinesHandle } from '@/components/sky/medicines-handle';
import { type Arrival, ShootingStars } from '@/components/sky/motion';
import { SkyView } from '@/components/sky/sky-view';
import {
  ArcSun,
  arcPoint,
  arcSpot,
  LANDING_MS,
  PATH_HEIGHT,
  type PathDose,
  SunPath,
} from '@/components/sky/sun-path';
import { useInsets } from '@/components/use-insets';
import { useLargeText } from '@/components/use-large-text';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import { asNeededToday } from '@/features/doses/as-needed';
import { useAnnounceDoses } from '@/features/doses/dose-actions';
import { dosesToday, UNDO_MS } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { needingHelp, setNeedingCount } from '@/features/doses/needing';
import { useDoses, useNow } from '@/features/doses/use-doses';
import type { Group, Member } from '@/features/groups/groups-api';
import { formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import { addDays } from '@/features/medicines/repeat';
import { useGroupMedicines } from '@/features/medicines/use-group-medicines';
import { useMedicinePhotos } from '@/features/medicines/use-medicine-photos';
import { useReloadOn } from '@/features/medicines/use-reload-on';
import { SetupPrompt } from '@/features/reminders/setup-prompt';
import { useStrings } from '@/i18n';
import { skyPhase } from '@/theme/sky';
import { useTheme } from '@/theme/use-theme';

import { AsNeededHero } from './as-needed-hero';
import { HeroDose, HeroTitle, heroStyles, UndoLink, useArtSize } from './hero';
import { heroFor, undoableByViewer } from './hero-state';

export type Viewer = { id: string; name: string; timezone: string };

/** How far the front hill rises behind the handle and the tabs. */
const HILLS = 146;
const HEADER = 48;

const CLOUDS = [
  { x: -34, y: 262, width: 130 },
  { x: 282, y: 320, width: 108 },
  { x: -30, y: 420, width: 96 },
];

type Props = {
  group: Group;
  viewer: Viewer;
  memberId: string;
  /** Show the group's name under the greeting, for someone in more than one. */
  showGroup?: boolean;
  /** Set on another person's page, which has a back arrow and its own copy of the tabs. */
  person?: boolean;
};

/**
 * A person's day: today as an arc of the sun, and in the middle the one dose to act on.
 * The same screen serves you and anyone in the group. Key it by group and member.
 */
export function PersonDay({ group, viewer, memberId, showGroup = false, person = false }: Props) {
  const t = useStrings();
  const { data, failed, paused, queued, refresh, refreshQueue, reconnect } = useDoses(
    group.id,
    viewer.id,
  );
  const {
    data: loaded,
    failed: medicinesFailed,
    reload: reloadMedicines,
  } = useGroupMedicines(group.id);
  // The doses reload on resume and on live changes: the medicines go with them.
  useReloadOn(data?.loadedAt, reloadMedicines);
  const now = useNow();
  const focused = useScreenFocused();
  const reduced = useReducedMotion();
  const moving = focused && !reduced;
  const large = useLargeText();
  const insets = useInsets();
  const tabsRoom = useTabsRoom();
  const { width } = useWindowDimensions();
  const artSize = useArtSize();

  const isMe = memberId === viewer.id;
  // Your own day does not wait to be listed among the members.
  const member =
    data?.members.find((each) => each.userId === memberId) ??
    (data && isMe && !person
      ? { userId: viewer.id, name: viewer.name, timezone: viewer.timezone, isAdmin: false }
      : undefined);
  const today = data && member ? dosesToday(data.doses, memberId, member.timezone, now) : [];
  const medicines = (loaded?.medicines ?? []).filter((each) => each.forUserId === memberId);
  const asNeeded = member ? asNeededToday(medicines, member, now) : [];
  const hero = heroFor(today, queued, asNeeded, loaded !== undefined && !medicinesFailed);
  const photos = useMedicinePhotos(medicines);

  useAnnounceDoses(data?.doses ?? NONE, data?.members ?? NOBODY, viewer.id, focused);
  const needing = data ? needingHelp(data.members, data.doses, viewer.id, now).length : undefined;
  useEffect(() => {
    if (needing !== undefined) setNeedingCount(group.id, needing);
  }, [group.id, needing]);

  // The flight of a pill just recorded, and what the screen keeps about it.
  const [flight, setFlight] = useState<FlightPlan | null>(null);
  const [landing, setLanding] = useState<string>();
  const [arrival, setArrival] = useState<Arrival>('first');
  const [refused, setRefused] = useState<string>();
  const rootRef = useRef<HostInstance>(null);
  const artRef = useRef<HostInstance>(null);
  const pathRef = useRef<HostInstance>(null);
  const measured = useRef<{ art?: Point; path?: Point }>({});
  const stopFlight = useCallback(() => {
    setFlight(null);
    setLanding(undefined);
  }, []);

  // Leaving the screen ends what was on its way, and what was said about the last tap.
  useFocusEffect(
    useCallback(
      () => () => {
        stopFlight();
        setRefused(undefined);
      },
      [stopFlight],
    ),
  );

  /** Where the picture and the arc are now, while they are still there. */
  function measure() {
    if (!moving) return;
    rootRef.current?.measureInWindow((rootX, rootY) => {
      artRef.current?.measureInWindow((x, y, w, h) => {
        measured.current.art = { x: x - rootX + w / 2, y: y - rootY + h / 2 };
      });
      pathRef.current?.measureInWindow((x, y) => {
        measured.current.path = { x: x - rootX, y: y - rootY };
      });
    });
  }

  function recorded(dose: Dose, status: 'taken' | 'skipped') {
    setRefused(undefined);
    setArrival('next');
    const { art, path } = measured.current;
    const index = today.findIndex((each) => each.id === dose.id);
    if (status !== 'taken' || !moving || !art || !path || index < 0 || today.length >= 10) return;
    const dot = arcPoint(arcSpot(index, today.length), width);
    setLanding(dose.id);
    setFlight({
      doseId: dose.id,
      from: art,
      to: { x: path.x + dot.x, y: path.y + dot.y },
      size: artSize,
      shape: dose.shape,
      colour: dose.colour,
    });
  }

  // Nothing is wrong with the person: there is simply no such person here any more.
  const gone = data !== undefined && !member;

  const focus = hero.kind === 'dose' ? hero.dose : undefined;
  const zone = member?.timezone ?? viewer.timezone;
  const clockNow = timeIn(zone, now);
  const phase = focus
    ? skyPhase(timeIn(zone, focus.scheduledAt))
    : hero.kind === 'done' && clockNow >= '17:00'
      ? 'night'
      : skyPhase(clockNow);

  const sunAt = focus
    ? today.length >= 10
      ? today.filter((dose) => dose.status === 'taken').length / today.length
      : arcSpot(today.indexOf(focus), today.length)
    : hero.kind === 'done'
      ? 1
      : 0.9;

  const taken = today.filter((dose) => dose.status === 'taken').length;
  const count = t.me.takenCount(taken, today.length);
  const openDay = () =>
    router.push({ pathname: '/day/[memberId]', params: { memberId, groupId: group.id } });
  const openMedicines = () =>
    router.push({ pathname: '/medicines', params: { memberId, groupId: group.id } });
  const handle = isMe ? t.me.medicines : t.me.theirMedicines(member?.name ?? '');
  const pathDoses: PathDose[] = today.map((dose) => ({
    id: dose.id,
    shape: dose.shape,
    colour: dose.colour,
    state: dose.status,
  }));
  const pathTop = insets.top + HEADER + 8;

  const shared = member && data && {
    owner: member,
    members: data.members,
    viewerId: viewer.id,
    now,
    onChanged: refresh,
    onQueueChanged: refreshQueue,
    onRefused: setRefused,
    onUndone: () => {
      setRefused(undefined);
      setArrival('back');
    },
  };
  const undoable = undoableByViewer(today, viewer.id, now, UNDO_MS);
  const undo = undoable && undoable.id !== focus?.id && shared && (
    <UndoLink key={undoable.id} dose={undoable} {...shared} />
  );

  const path =
    today.length > 0 ? (
      <SunPath
        doses={pathDoses}
        focus={focus?.id}
        count={count}
        label={t.today.ringLabel(taken, today.length)}
        onOpen={openDay}
        moving={moving}
        landing={landing}
      />
    ) : (
      <View style={{ height: PATH_HEIGHT }} />
    );

  return (
    <View ref={rootRef} collapsable={false} style={styles.fill}>
      <SkyView
        phase={phase}
        // With large text the content reaches lower, and dark ink must not sit on the
        // front hill.
        hills={large ? tabsRoom : HILLS}
        clouds={CLOUDS}
        active={focused}
        sun={(moon) =>
          large || today.length === 0 ? null : (
            <ArcSun
              t={sunAt}
              top={pathTop}
              moon={moon}
              moving={moving}
              delay={flight ? LANDING_MS + 230 : 0}
            />
          )
        }>
        <View
          style={styles.fill}
          importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
          <Header
            person={person}
            member={member}
            viewer={viewer}
            group={showGroup && !person ? group : undefined}
            now={now}
            moving={moving}
          />

          {!large && (
            <View ref={pathRef} collapsable={false} style={styles.path}>
              {/* The offer to set up reminders takes the path's place until it is answered. */}
              {isMe && !person ? (
                <SetupPrompt instead={path} />
              ) : (
                path
              )}
            </View>
          )}

          <ScrollView
            style={styles.fill}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}>
            {large && isMe && !person && <SetupPrompt />}
            {large && today.length > 0 && (
              <Button label={count} variant="secondary" icon="chevron_right" onPress={openDay} />
            )}
            {paused && data && (
              <Card>
                <Message tone="error">
                  {t.today.paused(formatTime(timeIn(viewer.timezone, data.loadedAt)))}
                </Message>
                <Button label={t.today.reconnect} variant="quiet" compact onPress={reconnect} />
              </Card>
            )}
            {medicinesFailed && (
              <Card>
                <Message tone="error">{t.medicines.loadFailed}</Message>
                <Button label={t.common.tryAgain} variant="secondary" compact onPress={reloadMedicines} />
              </Card>
            )}
            {refused && (
              <Card>
                <Message tone="error">{refused}</Message>
              </Card>
            )}

            {(data ? hero.kind === 'unknown' && !medicinesFailed && !gone : !failed) && <Loading />}
            {!data && failed && (
              <View style={heroStyles.hero}>
                <HeroTitle accent={t.common.didNotLoadAccent}>{t.common.didNotLoad}</HeroTitle>
                <Message tone="error">{t.today.loadFailed}</Message>
                <View style={heroStyles.actions}>
                  <Button
                    big
                    label={t.common.tryAgain}
                    accessibilityLabel={t.today.loadAgain}
                    onPress={refresh}
                  />
                </View>
              </View>
            )}
            {gone && (
              <View style={heroStyles.hero}>
                <Message style={heroStyles.centre}>{t.common.gone}</Message>
                <Button label={t.common.backToGroup} onPress={() => router.dismissTo('/group')} />
              </View>
            )}

            {shared && hero.kind === 'dose' && (
              <HeroDose
                key={hero.dose.id}
                dose={hero.dose}
                queuedAs={hero.queuedAs}
                {...shared}
                onRecorded={(status) => recorded(hero.dose, status)}
                onPressRecord={measure}
                viewerZone={viewer.timezone}
                photoUri={hero.dose.medicineId ? photos[hero.dose.medicineId] : undefined}
                arrival={arrival}
                delay={flight ? LANDING_MS + 310 : 0}
                moving={moving}
                artRef={artRef}
                undo={undo}
                holding={flight !== null && flight.doseId !== hero.dose.id}
              />
            )}
            {shared && data && hero.kind === 'as-needed' && (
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
                artRef={artRef}
              />
            )}
            {data && member && hero.kind === 'done' && (
              <Done
                skipped={hero.skipped}
                tomorrow={firstTomorrow(data.doses, member, now)}
                member={member}
                undo={undo}
              />
            )}
            {data && member && hero.kind === 'quiet' && (
              <View style={heroStyles.hero}>
                <HeroTitle accent={t.today.quietAccent}>{t.today.quietTitle}</HeroTitle>
                <Message style={heroStyles.centre}>{t.today.quiet}</Message>
                <View style={heroStyles.actions}>
                  <Button big label={t.today.viewMedicines} onPress={openMedicines} />
                  {undo}
                </View>
              </View>
            )}

            {large && member && <Button label={handle} variant="secondary" onPress={openMedicines} />}
          </ScrollView>

          <View style={{ marginBottom: tabsRoom, paddingTop: large ? 0 : 12 }}>
            {!large && member && <MedicinesHandle label={handle} onOpen={openMedicines} />}
          </View>
        </View>
      </SkyView>
      {person && <HillTabs selected="family" onSelect={goTo} />}
      {hero.kind === 'done' && moving && <ShootingStars />}
      {flight && <Flight plan={flight} onDone={stopFlight} />}
    </View>
  );
}

const NONE: Dose[] = [];
const NOBODY: Member[] = [];

export const goTo = (place: Place) => router.dismissTo(place === 'me' ? '/today' : '/group');

/** The earliest dose of tomorrow, where the person is. */
function firstTomorrow(doses: Dose[], member: Member, now: number): Dose | undefined {
  const tomorrow = addDays(todayIn(member.timezone, new Date(now)), 1);
  return doses
    .filter(
      (dose) =>
        dose.userId === member.userId &&
        !dose.asNeeded &&
        todayIn(member.timezone, new Date(dose.scheduledAt)) === tomorrow,
    )
    .sort((a, b) => a.scheduledAt - b.scheduledAt)[0];
}

function Done(props: {
  skipped: boolean;
  tomorrow?: Dose;
  member: Member;
  undo: ReactNode;
}) {
  const t = useStrings();
  const { skipped, tomorrow, member, undo } = props;
  return (
    <View style={heroStyles.hero}>
      <HeroTitle accent={skipped ? t.me.allRecordedAccent : t.me.allDoneAccent}>
        {skipped ? t.me.allRecorded : t.me.allDone}
      </HeroTitle>
      {tomorrow && (
        <Message style={heroStyles.centre}>
          {t.me.seeYou(formatTime(timeIn(member.timezone, tomorrow.scheduledAt)))}
        </Message>
      )}
      <View style={heroStyles.actions}>{undo}</View>
    </View>
  );
}

function Header(props: {
  person: boolean;
  member?: Member;
  viewer: Viewer;
  group?: Group;
  now: number;
  moving: boolean;
}) {
  const t = useStrings();
  const { colors, typography } = useTheme();
  const insets = useInsets();
  const { person, member, viewer, group, now } = props;
  const hour = Number(timeIn(viewer.timezone, now).slice(0, 2));
  const mine = member?.userId === viewer.id;

  return (
    <View style={[styles.header, { marginTop: insets.top }]}>
      {person ? (
        <>
          <IconButton
            icon="arrow_back"
            label={t.common.back}
            onPress={() => (router.canGoBack() ? router.back() : goTo('family'))}
          />
          <View style={styles.fill} />
          {member && (
            <>
              <Avatar id={member.userId} name={member.name} size={44} />
              <Text accessibilityRole="header" style={[typography.doseName, { color: colors.text }]}>
                {mine ? t.today.yourDay : t.me.theirDay(member.name)}
              </Text>
            </>
          )}
        </>
      ) : (
        <>
          <View style={styles.fill}>
            <Text accessibilityRole="header" style={[typography.body, { color: colors.text }]}>
              {`${t.today.greeting(hour)} `}
              <Text style={{ fontFamily: typography.doseName.fontFamily, fontWeight: typography.doseName.fontWeight }}>
                {viewer.name}
              </Text>
            </Text>
            {group && <Message style={typography.caption}>{group.name}</Message>}
          </View>
          <IconButton
            icon="settings"
            label={t.tabs.settings}
            onPress={() => router.push('/settings')}
          />
        </>
      )}
    </View>
  );
}

function Loading() {
  const t = useStrings();
  const size = useArtSize();
  const { colors } = useTheme();
  const block = (w: number, h: number) => (
    <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: colors.surface }} />
  );
  return (
    <View style={heroStyles.hero}>
      <Shimmer style={styles.loading}>
        {block(size, size)}
        {block(220, 36)}
        {block(300, 64)}
      </Shimmer>
      <Message style={heroStyles.centre}>{t.today.loading}</Message>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    minHeight: HEADER,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 22,
  },
  path: { marginTop: 8, minHeight: PATH_HEIGHT },
  content: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 22, gap: 8 },
  loading: { alignItems: 'center', gap: 16, marginBottom: 12 },
});
