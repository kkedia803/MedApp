import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { type HostInstance, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Message } from '@/components/message';
import { Shimmer } from '@/components/motion';
import { Flight, type FlightPlan, type Point } from '@/components/sky/flight';
import { useTabsRoom } from '@/components/sky/hill-tabs';
import { type Arrival, ShootingStar } from '@/components/sky/motion';
import { SkyView } from '@/components/sky/sky-view';
import { ArcSun, arcPoint, arcSpot, PATH_HEIGHT, type PathDose, SunPath } from '@/components/sky/sun-path';
import { FLY_MS } from '@/components/sky/timing';
import { useInsets } from '@/components/use-insets';
import { useLargeText } from '@/components/use-large-text';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import type { Dose } from '@/features/doses/doses-api';
import type { Group, Member } from '@/features/groups/groups-api';
import { formatTime, timeIn } from '@/features/medicines/date-time';
import { SetupPrompt } from '@/features/reminders/setup-prompt';
import { useStrings } from '@/i18n';
import { skyPhase } from '@/theme/sky';
import { useTheme } from '@/theme/use-theme';

import { AsNeededHero } from './as-needed-hero';
import {
  DayNotices,
  Done,
  firstTomorrow,
  HeroDose,
  HeroTitle,
  heroStyles,
  UndoLink,
  useArtSize,
} from './hero';
import { usePersonDay, type Viewer } from './use-person-day';

const HEADER = 48;
/** The front hill rises this far above the bar; the content ends a little lower. */
const HILL_OVER_BAR = 36;
const CONTENT_OVER_BAR = 32;

const CLOUDS = [
  { x: -34, y: 262, width: 130 },
  { x: 282, y: 320, width: 108 },
  { x: -30, y: 420, width: 96 },
];

type Props = {
  group: Group;
  viewer: Viewer;
  /** Show the group's name under the greeting, for someone in more than one. */
  showGroup?: boolean;
};

/**
 * Your own day: today as an arc of the sun, and in the middle the one dose to act on.
 * Key it by group.
 */
export function PersonDay({ group, viewer, showGroup = false }: Props) {
  const t = useStrings();
  const focused = useScreenFocused();
  const day = usePersonDay(group, viewer, viewer.id, focused);
  const { data, failed, queued, refresh, now, member, today, hero, photos, recorder } = day;
  const reduced = useReducedMotion();
  const moving = focused && !reduced;
  const large = useLargeText();
  const insets = useInsets();
  const tabsRoom = useTabsRoom();
  const { width } = useWindowDimensions();
  const artSize = useArtSize();

  // The flight of a pill just recorded or undone, and what the screen keeps about it.
  const [flight, setFlight] = useState<FlightPlan | null>(null);
  const [landing, setLanding] = useState<string>();
  const [arrival, setArrival] = useState<Arrival>('first');
  const rootRef = useRef<HostInstance>(null);
  const artRef = useRef<HostInstance>(null);
  const pathRef = useRef<HostInstance>(null);
  const measured = useRef<{ art?: Point; path?: Point }>({});
  const stopFlight = useCallback(() => {
    setFlight(null);
    setLanding(undefined);
  }, []);

  // Leaving the screen ends what was on its way.
  useFocusEffect(useCallback(() => stopFlight, [stopFlight]));

  /** Flies `dose` between the middle and its dot, if both places are known. */
  function fly(dose: Dose, back: boolean) {
    const { art, path } = measured.current;
    const index = today.findIndex((each) => each.id === dose.id);
    if (!moving || large || !art || !path || index < 0 || today.length >= 10) return false;
    const dot = arcPoint(arcSpot(index, today.length), width);
    setLanding(back ? undefined : dose.id);
    setFlight({
      from: art,
      to: { x: path.x + dot.x, y: path.y + dot.y },
      size: artSize,
      shape: dose.shape,
      colour: dose.colour,
      back,
    });
    return true;
  }

  /** At the tap, while the picture is still there: the pill leaves before the answer comes. */
  function take(dose: Dose, status: 'taken' | 'skipped') {
    if (!recorder.accept()) return false;
    setArrival('next');
    if (status === 'taken' && moving) {
      rootRef.current?.measureInWindow((rootX, rootY) => {
        pathRef.current?.measureInWindow((x, y) => {
          measured.current.path = { x: x - rootX, y: y - rootY };
        });
        artRef.current?.measureInWindow((x, y, w, h) => {
          measured.current.art = { x: x - rootX + w / 2, y: y - rootY + h / 2 };
          fly(dose, false);
        });
      });
    }
    return true;
  }

  function undone(dose: Dose) {
    recorder.forget(dose.id);
    recorder.clearNotice();
    setArrival(fly(dose, true) ? 'back' : 'next');
  }

  const focus = hero.kind === 'dose' ? hero.dose : undefined;
  const zone = member?.timezone ?? viewer.timezone;
  const clockNow = timeIn(zone, now);
  const phase = focus
    ? skyPhase(timeIn(zone, focus.scheduledAt))
    : hero.kind === 'done' && clockNow >= '17:00'
      ? 'night'
      : skyPhase(clockNow);
  const taken = today.filter((dose) => dose.status === 'taken').length;
  const sunAt = focus
    ? today.length >= 10
      ? taken / today.length
      : arcSpot(today.indexOf(focus), today.length)
    : hero.kind === 'done'
      ? 1
      : 0.9;
  // The sun and sky move on once the pill has landed.
  const wait = flight && !flight.back ? FLY_MS : 0;

  const count = t.me.takenCount(taken, today.length);
  const openDay = () =>
    router.push({ pathname: '/day/[memberId]', params: { memberId: viewer.id, groupId: group.id } });
  const pathDoses: PathDose[] = today.map((dose) => ({
    id: dose.id,
    shape: dose.shape,
    colour: dose.colour,
    state: dose.status,
  }));
  const pathTop = insets.top + HEADER + 8;

  const shared = day.shared;
  const undoable = day.undoable;
  const undo = undoable && undoable.id !== focus?.id && shared && (
    <UndoLink key={undoable.id} dose={undoable} {...shared} onUndone={() => undone(undoable)} />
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
        tab="me"
        phase={phase}
        delay={wait}
        // The bar rests on the front hill, however tall the text makes it.
        hills={tabsRoom + HILL_OVER_BAR}
        clouds={CLOUDS}
        active={focused}
        sun={(moon) =>
          large || today.length === 0 ? null : (
            <ArcSun t={sunAt} top={pathTop} moon={moon} moving={moving} delay={wait} />
          )
        }>
        <View style={styles.fill} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
          <Header viewer={viewer} group={showGroup ? group : undefined} now={now} />

          {!large && (
            <View ref={pathRef} collapsable={false} style={styles.path}>
              {/* The offer to set up reminders takes the path's place until it is answered. */}
              <SetupPrompt instead={path} />
            </View>
          )}

          <ScrollView
            style={[styles.fill, { marginBottom: tabsRoom + CONTENT_OVER_BAR }]}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}>
            {large && <SetupPrompt />}
            {large && today.length > 0 && (
              <Button label={count} variant="secondary" icon="chevron_right" onPress={openDay} />
            )}
            <DayNotices day={day} viewerZone={viewer.timezone} />

            {(data ? hero.kind === 'unknown' && !day.medicinesFailed : !failed) && <Loading />}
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
                    t.dose.context(null, hero.dose.medicine, clock(shared.owner, hero.dose)),
                  )
                }
                onTake={(status) => take(hero.dose, status)}
                viewerZone={viewer.timezone}
                photoUri={hero.dose.medicineId ? photos[hero.dose.medicineId] : undefined}
                arrival={arrival}
                moving={moving}
                artRef={artRef}
                undo={undo}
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
              <Done skipped={hero.skipped} tomorrow={firstTomorrow(data.doses, member, now)}>
                {undo}
              </Done>
            )}
            {data && member && hero.kind === 'quiet' && (
              <View style={heroStyles.hero}>
                <HeroTitle accent={t.today.quietAccent}>{t.today.quietTitle}</HeroTitle>
                <Message style={heroStyles.centre}>{t.today.quiet}</Message>
                <View style={heroStyles.actions}>
                  <Button big label={t.today.viewMedicines} onPress={() => router.navigate('/medicines')} />
                  {undo}
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </SkyView>
      {hero.kind === 'done' && moving && <ShootingStar />}
      {flight && <Flight plan={flight} onDone={stopFlight} />}
    </View>
  );
}

const clock = (owner: Member, dose: Dose) => formatTime(timeIn(owner.timezone, dose.scheduledAt));

function Header({ viewer, group, now }: { viewer: Viewer; group?: Group; now: number }) {
  const t = useStrings();
  const { colors, typography } = useTheme();
  const insets = useInsets();
  const hour = Number(timeIn(viewer.timezone, now).slice(0, 2));

  return (
    <View style={[styles.header, { marginTop: insets.top }]}>
      <View style={styles.fill}>
        <Text accessibilityRole="header" style={[typography.body, { color: colors.text }]}>
          {`${t.today.greeting(hour)} `}
          <Text style={{ fontFamily: typography.doseName.fontFamily, fontWeight: typography.doseName.fontWeight }}>
            {viewer.name}
          </Text>
        </Text>
        {group && <Message style={typography.caption}>{group.name}</Message>}
      </View>
      <IconButton icon="settings" label={t.tabs.settings} onPress={() => router.push('/settings')} />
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
