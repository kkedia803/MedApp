import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { SlidePanel } from '@/components/sky/slide-panel';
import { SHEET_IN_MS, SHEET_OUT_MS } from '@/components/sky/timing';
import { Title } from '@/components/title';
import { useFocusOnOpen } from '@/components/use-focus-on-open';
import { useInsets } from '@/components/use-insets';
import { useScreenFocused } from '@/components/use-screen-focused';
import { AsNeededList, asNeededToday } from '@/features/doses/as-needed';
import { useAnnounceDoses } from '@/features/doses/dose-actions';
import type { Dose } from '@/features/doses/doses-api';
import { MemberDoses } from '@/features/doses/member-doses';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { closeModal } from '@/features/groups/close-modal';
import type { Member } from '@/features/groups/groups-api';
import { formatTime, timeIn } from '@/features/medicines/date-time';
import { useMedicines } from '@/features/medicines/use-medicines';
import { useReloadOn } from '@/features/medicines/use-reload-on';
import { mayEdit, type Viewer } from '@/features/permissions/circle';
import { useViewer } from '@/features/permissions/use-circle';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { useWeek } from './use-week';
import { WeekStrip } from './week-strip';

const leave = () => closeModal('/today');

/** All of one person's day, over their screen. */
export function DaySheetScreen() {
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  const viewer = useViewer();
  const t = useStrings();
  const { colors, radii, spacing } = useTheme();
  const insets = useInsets();

  return (
    <SlidePanel
      openMs={SHEET_IN_MS}
      closeMs={SHEET_OUT_MS}
      onClose={leave}
      scrim={(close) => <Pressable accessible={false} style={styles.scrim} onPress={close} />}>
      {(close, drag) => (
        <View style={styles.bottom} pointerEvents="box-none">
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: colors.sheet,
                borderTopLeftRadius: radii.sheet,
                borderTopRightRadius: radii.sheet,
                paddingBottom: insets.bottom,
              },
            ]}>
            <View {...drag}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.common.close}
                onPress={close}
                style={styles.grabArea}>
                <View style={[styles.grab, { backgroundColor: colors.border }]} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: spacing.xl, gap: spacing.md }}>
              {viewer && <Day key={memberId} memberId={memberId} viewer={viewer} />}
              {!viewer && <Message>{t.common.gone}</Message>}
            </ScrollView>
          </View>
        </View>
      )}
    </SlidePanel>
  );
}

type DayProps = { memberId: string; viewer: Viewer };

function Day({ memberId, viewer }: DayProps) {
  const t = useStrings();
  const { data, failed, paused, queued, refresh, refreshQueue, reconnect } = useDoses(viewer, {
    userId: memberId,
  });
  const {
    data: loaded,
    failed: medicinesFailed,
    reload: reloadMedicines,
  } = useMedicines(viewer, { userId: memberId });
  useReloadOn(data?.loadedAt, reloadMedicines);
  const now = useNow();
  const focused = useScreenFocused();
  const heading = useFocusOnOpen();

  useAnnounceDoses(data?.doses ?? NONE, data?.members ?? NOBODY, viewer.id, focused);

  const member = data?.members.find((each) => each.userId === memberId);
  const isMe = memberId === viewer.id;
  const canEdit = data ? mayEdit(data.circle, memberId) : isMe;
  const medicines = loaded?.medicines ?? [];
  const whenNeeded = member ? asNeededToday(medicines, member, now) : [];
  const changeKey = data?.doses.map((dose) => `${dose.id} ${dose.status}`).join() ?? '';

  return (
    <>
      <Title ref={heading} size="heading" accent={t.me.dayAccent}>
        {isMe ? t.today.yourDay : t.me.theirDay(member?.name ?? '')}
      </Title>
      {paused && data && (
        <>
          <Message tone="error">
            {t.today.paused(formatTime(timeIn(viewer.timezone, data.loadedAt)))}
          </Message>
          <Button label={t.today.reconnect} variant="quiet" compact onPress={reconnect} />
        </>
      )}
      {!data &&
        (failed ? (
          <>
            <Message tone="error">{t.today.loadFailed}</Message>
            <Button label={t.common.tryAgain} accessibilityLabel={t.today.loadAgain} onPress={refresh} />
          </>
        ) : (
          <Message tone="muted">{t.today.loading}</Message>
        ))}
      {data && !member && <Message>{t.common.gone}</Message>}
      {data && member && (
        <>
          {!canEdit && <Message tone="muted">{t.me.viewOnlyNote(member.name)}</Message>}
          <MemberDoses
            member={member}
            members={data.members}
            viewer={viewer}
            canEdit={canEdit}
            doses={data.doses}
            queued={queued}
            now={now}
            onChanged={refresh}
            onQueueChanged={refreshQueue}
          />
          {medicinesFailed && (
            <>
              <Message tone="error">{t.medicines.loadFailed}</Message>
              <Button label={t.common.tryAgain} variant="secondary" onPress={reloadMedicines} />
            </>
          )}
          {whenNeeded.length > 0 && (
            <>
              <Overline>{t.asNeeded.heading}</Overline>
              <AsNeededList
                medicines={whenNeeded}
                owner={member}
                members={data.members}
                viewerId={viewer.id}
                canEdit={canEdit}
                doses={data.doses}
                now={now}
                onChanged={refresh}
              />
            </>
          )}
          <Week member={member} changeKey={changeKey} now={now} />
          <Button
            label={t.history.link}
            variant="link"
            icon="chevron_right"
            onPress={() => router.push({ pathname: '/history/[memberId]', params: { memberId } })}
          />
        </>
      )}
    </>
  );
}

const NONE: Dose[] = [];
const NOBODY: Member[] = [];

function Week(props: { member: Member; changeKey: string; now: number }) {
  const { member, changeKey, now } = props;
  const week = useWeek(member.userId, member.timezone, changeKey, now);
  if (!week) return null;
  return (
    <View>
      <WeekStrip days={week} />
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16,14,31,0.55)' },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '95%' },
  grabArea: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  grab: { width: 46, height: 5, borderRadius: 3, opacity: 0.6 },
});
