import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Shimmer } from '@/components/motion';
import { useTabsRoom } from '@/components/sky/hill-tabs';
import { Drift } from '@/components/sky/motion';
import { SkyView } from '@/components/sky/sky-view';
import { Title } from '@/components/title';
import { useInsets } from '@/components/use-insets';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import { useAuth } from '@/features/auth/auth-provider';
import { dosesToday } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { needingHelp, setNeedingCount } from '@/features/doses/needing';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { formatTime, timeIn, todayIn } from '@/features/medicines/date-time';
import type { Medicine } from '@/features/medicines/medicines-api';
import { stockNotes } from '@/features/medicines/stock';
import { useGroupMedicines } from '@/features/medicines/use-group-medicines';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { GroupTab } from './group-tab';
import type { Group, Member } from './groups-api';
import { useGroups } from './groups-provider';

type Viewer = { id: string; timezone: string };

const HILLS = 96;
const CLOUDS = [
  { x: -30, y: 330, width: 120 },
  { x: 276, y: 380, width: 112 },
];

/** Who in the family needs help today, and everyone's day a tap away. */
export function FamilyScreen() {
  const { profile } = useAuth();
  const { activeGroup, reload } = useGroups();
  const t = useStrings();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  if (!profile) return null;

  if (!activeGroup) {
    return (
      <GroupTab
        title={t.family.title}
        accent={t.family.titleAccent}
        empty={t.common.notJoined}
        noGroup={
          <>
            <Button label={t.family.create} onPress={() => router.push('/group/create')} />
            <Button label={t.family.join} variant="secondary" onPress={() => router.push('/group/join')} />
          </>
        }>
        {() => null}
      </GroupTab>
    );
  }
  return (
    <Overview
      key={activeGroup.id}
      group={activeGroup}
      viewer={{ id: profile.id, timezone: profile.timezone }}
    />
  );
}

function Overview({ group, viewer }: { group: Group; viewer: Viewer }) {
  const { data, failed, refresh } = useDoses(group.id, viewer.id);
  const medicines = useGroupMedicines(group.id).data?.medicines ?? [];
  const t = useStrings();
  const now = useNow();
  const focused = useScreenFocused();
  const reduced = useReducedMotion();
  const moving = focused && !reduced;
  const insets = useInsets();
  const tabsRoom = useTabsRoom();
  const [chosen, setChosen] = useState<string>();

  const isMe = (member: Member) => member.userId === viewer.id;
  const members = [...(data?.members ?? [])].sort(
    (a, b) => Number(isMe(b)) - Number(isMe(a)) || a.name.localeCompare(b.name),
  );
  const needing = data ? needingHelp(members, data.doses, viewer.id, now) : [];
  const count = data ? needing.length : undefined;
  useEffect(() => {
    if (count !== undefined) setNeedingCount(group.id, count);
  }, [group.id, count]);

  const today = (member: Member) => dosesToday(data!.doses, member.userId, member.timezone, now);
  const shown = needing.find((member) => member.userId === chosen) ?? needing[0];
  const open = (member: Member) =>
    isMe(member)
      ? router.navigate('/today')
      : router.push({
          pathname: '/member/[memberId]',
          params: { memberId: member.userId, groupId: group.id },
        });
  // With several needing help, a marked face shows that person below first.
  const press = (member: Member) => {
    if (member !== shown && needing.includes(member)) setChosen(member.userId);
    else open(member);
  };

  return (
    <SkyView hills={HILLS} clouds={CLOUDS} active={focused}>
      <ScrollView
        importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}
        // Ends above the tabs, so that nothing scrolls onto the front hill.
        style={{ marginBottom: tabsRoom + 16 }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <View style={styles.header}>
          <View style={styles.fill}>
            <Title accent={t.family.titleAccent}>{t.family.title}</Title>
            <Message>{data ? t.family.needs(group.name, needing.length) : group.name}</Message>
          </View>
          <Button
            label={t.settings.manage}
            accessibilityLabel={t.family.manage}
            variant="secondary"
            compact
            icon="group"
            onPress={() => router.push('/group/manage')}
          />
        </View>

        {!data &&
          (failed ? (
            <>
              <Message tone="error">{t.family.loadFailed}</Message>
              <Button label={t.common.tryAgain} accessibilityLabel={t.family.loadAgain} onPress={refresh} />
            </>
          ) : (
            <Skeleton />
          ))}

        {data && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.faces}>
            {members.map((member, index) => (
              <Animated.View
                key={member.userId}
                entering={moving ? ZoomIn.delay(index * 90) : undefined}>
                <Face
                  member={member}
                  you={isMe(member)}
                  doses={today(member)}
                  medicines={medicines}
                  now={now}
                  selected={member === shown}
                  help={needing.includes(member)}
                  onPress={() => press(member)}
                />
              </Animated.View>
            ))}
          </ScrollView>
        )}

        {data && shown && (
          <Help member={shown} doses={today(shown)} moving={moving} onOpen={() => open(shown)} />
        )}
        {data && !shown && members.length > 1 && (
          <Title accent={t.family.allOnTrackAccent} style={styles.centre}>
            {t.family.allOnTrack}
          </Title>
        )}
        {data && members.length === 1 && (
          <View style={styles.alone}>
            <Title accent={t.family.justYouAccent} style={styles.centre}>
              {t.family.justYou}
            </Title>
            <Message style={styles.centre}>{t.family.inviteToSee}</Message>
            <Button big label={t.family.inviteSomeone} onPress={() => router.push('/group/invite')} />
          </View>
        )}
      </ScrollView>
    </SkyView>
  );
}

/** One line about someone's day. */
function useLine(member: Member, doses: Dose[], medicines: Medicine[], now: number): string {
  const t = useStrings();
  const taken = doses.filter((dose) => dose.status === 'taken').length;
  const next = doses.find((dose) => dose.status === 'pending');
  const day = () => {
    if (doses.length === 0) return t.family.noDoses;
    if (doses.some((dose) => dose.status === 'missed')) return t.status.missed;
    if (taken === doses.length) return t.family.allTaken;
    if (next && taken === 0) return t.family.at(formatTime(timeIn(member.timezone, next.scheduledAt)));
    return t.family.count(taken, doses.length);
  };
  // Running low or near expiry: said here, as a stock alert names nobody.
  const look = medicines.some(
    (medicine) =>
      medicine.forUserId === member.userId &&
      medicine.active &&
      stockNotes(medicine, todayIn(member.timezone, new Date(now))).some((note) => note.tone !== 'normal'),
  );
  return look ? `${day()} · ${t.family.checkMedicines}` : day();
}

type FaceProps = {
  member: Member;
  you: boolean;
  doses: Dose[];
  medicines: Medicine[];
  now: number;
  selected: boolean;
  help: boolean;
  onPress: () => void;
};

function Face({ member, you, doses, medicines, now, selected, help, onPress }: FaceProps) {
  const t = useStrings();
  const { colors, typography } = useTheme();
  const line = useLine(member, doses, medicines, now);
  const name = you ? t.common.you : member.name;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${you ? t.common.nameAndYou(member.name) : member.name}, ${line}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.face}>
      <View style={[styles.ring, { borderColor: selected ? colors.text : 'transparent' }]}>
        <Avatar id={member.userId} name={member.name} size={62} />
        {help && (
          <View style={styles.mark}>
            <Text allowFontScaling={false} style={styles.markText}>
              !
            </Text>
          </View>
        )}
      </View>
      <Text style={[typography.label, styles.centre, { color: colors.text }]}>{name}</Text>
      <Text style={[typography.caption, styles.centre, { color: colors.text }]}>{line}</Text>
    </Pressable>
  );
}

/** The person to look after now, and the two things to do. */
function Help({ member, doses, moving, onOpen }: { member: Member; doses: Dose[]; moving: boolean; onOpen: () => void }) {
  const t = useStrings();
  const { typography } = useTheme();
  // A short phone keeps both buttons in view.
  const short = useWindowDimensions().height < 720;
  const dose = doses.find((each) => each.status === 'missed')!;
  const time = formatTime(timeIn(member.timezone, dose.scheduledAt));

  return (
    <View style={styles.help}>
      <Drift moving={moving}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.family.openDay(member.name)} onPress={onOpen}>
          <Avatar id={member.userId} name={member.name} size={short ? 80 : 140} />
        </Pressable>
      </Drift>
      <Title style={[short ? typography.title : typography.hero, styles.centre]}>{member.name}</Title>
      <Message style={styles.centre}>{t.family.missedAt(dose.medicine, time)}</Message>
      <View style={styles.actions}>
        <Button
          big
          label={t.family.remind(member.name)}
          accessibilityLabel={t.dose.sendNudgeTo(member.name)}
          icon="notifications"
          onPress={() => router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: dose.id } })}
        />
        <Button label={t.family.openDay(member.name)} variant="secondary" onPress={onOpen} />
      </View>
    </View>
  );
}

function Skeleton() {
  const { colors } = useTheme();
  return (
    <Shimmer style={styles.faces}>
      {[0, 1, 2].map((item) => (
        <View key={item} style={[styles.skeleton, { backgroundColor: colors.surface }]} />
      ))}
    </Shimmer>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 22, gap: 18, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  faces: { flexDirection: 'row', flexGrow: 1, justifyContent: 'space-around', gap: 8 },
  face: { minWidth: 76, maxWidth: 130, alignItems: 'center', gap: 2 },
  ring: { borderWidth: 3, borderRadius: 40, padding: 3 },
  mark: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#B42B3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  help: { alignItems: 'center', gap: 6, marginTop: 'auto' },
  actions: { alignSelf: 'stretch', gap: 6, marginTop: 8 },
  alone: { marginTop: 'auto', gap: 10 },
  centre: { textAlign: 'center' },
  skeleton: { width: 68, height: 68, borderRadius: 34 },
});
