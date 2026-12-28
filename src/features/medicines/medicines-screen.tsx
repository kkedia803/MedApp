import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Message } from '@/components/message';
import { HillTabs, useTabsRoom } from '@/components/sky/hill-tabs';
import { SkyView } from '@/components/sky/sky-view';
import { SlidePanel } from '@/components/sky/slide-panel';
import { Title } from '@/components/title';
import { useFocusOnOpen } from '@/components/use-focus-on-open';
import { useInsets } from '@/components/use-insets';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useScreenFocused } from '@/components/use-screen-focused';
import { useAuth } from '@/features/auth/auth-provider';
import { asNeededToday } from '@/features/doses/as-needed';
import { useDoses, useNow } from '@/features/doses/use-doses';
import type { Group } from '@/features/groups/groups-api';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { AsNeededRow, MedicineRow } from './medicine-list';
import { useGroupMedicines } from './use-group-medicines';
import { useMedicinePhotos } from './use-medicine-photos';
import { useModalGroup } from './use-modal-group';

const CLOUDS = [{ x: 282, y: 130, width: 100 }];

/** One person's medicines, slid up over their day. */
export function MedicinesScreen() {
  const params = useLocalSearchParams<{ memberId?: string; groupId?: string }>();
  const { profile } = useAuth();
  const { group, pending } = useModalGroup(params.groupId);
  const memberId = params.memberId ?? profile?.id;
  // Gone for a moment while signing out.
  if (!profile || !memberId) return null;

  return (
    <SlidePanel>
      {(close, drag) => (
        <Panel
          group={group}
          pending={pending}
          memberId={memberId}
          viewerId={profile.id}
          close={close}
          drag={drag}
        />
      )}
    </SlidePanel>
  );
}

type PanelProps = {
  group?: Group;
  pending?: ReactNode;
  memberId: string;
  viewerId: string;
  close: () => void;
  drag: object;
};

function Panel({ group, pending, memberId, viewerId, close, drag }: PanelProps) {
  const focused = useScreenFocused();
  const tabsRoom = useTabsRoom();
  const t = useStrings();

  return (
    <View style={styles.fill}>
      <SkyView hills={96} sun={{ x: 334, y: 108 }} clouds={CLOUDS} active={focused}>
        <View
          style={[styles.fill, { marginBottom: tabsRoom }]}
          importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
          {group ? (
            <List
              key={`${group.id} ${memberId}`}
              group={group}
              memberId={memberId}
              viewerId={viewerId}
              moving={focused}
              close={close}
              drag={drag}
            />
          ) : (
            <>
              <Back label={t.me.back} close={close} drag={drag} />
              <View style={styles.pad}>
                {pending ?? (
                  <EmptyState art="box" title={t.medicines.nothingTitle} accent={t.medicines.nothingAccent} message={t.medicines.empty}>
                    <Button label={t.family.goToFamily} onPress={() => router.dismissTo('/group')} />
                  </EmptyState>
                )}
              </View>
            </>
          )}
        </View>
      </SkyView>
      <HillTabs
        selected={memberId === viewerId ? 'me' : 'family'}
        onSelect={(place) => router.dismissTo(place === 'me' ? '/today' : '/group')}
      />
    </View>
  );
}

/** The grab bar, which can be pulled down, and the way back in words. */
function Back({ label, close, drag }: { label: string; close: () => void; drag: object }) {
  const { colors, typography } = useTheme();
  const insets = useInsets();

  return (
    <View {...drag} style={[styles.back, { paddingTop: insets.top }]}>
      <View style={[styles.grab, { backgroundColor: colors.text }]} />
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={close} style={styles.backButton}>
        <Text style={[typography.label, { color: colors.text, textAlign: 'center' }]}>{`⌄ ${label}`}</Text>
      </Pressable>
    </View>
  );
}

type ListProps = {
  group: Group;
  memberId: string;
  viewerId: string;
  moving: boolean;
  close: () => void;
  drag: object;
};

function List({ group, memberId, viewerId, moving: focused, close, drag }: ListProps) {
  const t = useStrings();
  const { spacing } = useTheme();
  const reduced = useReducedMotion();
  const moving = focused && !reduced;
  const { data, failed, reload } = useGroupMedicines(group.id);
  const { data: dosed, refresh } = useDoses(group.id, viewerId);
  const doses = dosed?.doses;
  const heading = useFocusOnOpen();
  const now = useNow();
  const [showStopped, setShowStopped] = useState(false);
  const owned = (data?.medicines ?? []).filter((medicine) => medicine.forUserId === memberId);
  const photos = useMedicinePhotos(owned);

  // A dose recorded on another phone (or here) changes the quantity: look again.
  const doseState = (doses ?? []).map((dose) => `${dose.id}:${dose.status}`).join(',');
  const seenDoses = useRef(doseState);
  useEffect(() => {
    if (seenDoses.current === doseState) return;
    seenDoses.current = doseState;
    reload();
  }, [doseState, reload]);

  const owner = data?.members.find((member) => member.userId === memberId);
  const isMe = memberId === viewerId;
  const title = isMe ? t.me.yourMedicines : t.me.theirMedicines(owner?.name ?? '');

  const active = owned.filter((medicine) => medicine.active);
  const stopped = owned.filter((medicine) => !medicine.active);
  const whenNeeded = new Set(owner ? asNeededToday(active, owner, now).map((each) => each.id) : []);
  // Scheduled ones first, then those with a Take now button.
  const current = [...active].sort(
    (a, b) => Number(whenNeeded.has(a.id)) - Number(whenNeeded.has(b.id)),
  );

  return (
    <>
      <Back
        label={isMe ? t.me.back : t.me.backTo(owner?.name ?? '')}
        close={close}
        drag={drag}
      />
      <ScrollView contentContainerStyle={[styles.pad, { gap: spacing.lg }]}>
        <Title ref={heading} accent={t.me.medicinesAccent} style={styles.title}>
          {title}
        </Title>
        {owner && owner.timezone !== data?.members.find((each) => each.userId === viewerId)?.timezone && (
          <Message>{t.medicines.timesIn(owner.timezone)}</Message>
        )}
        {failed && (
          <>
            <Message tone="error">{t.medicines.loadFailed}</Message>
            <Button label={t.common.tryAgain} variant="secondary" onPress={reload} />
          </>
        )}
        {!data && !failed && <Message>{t.medicines.loading}</Message>}
        {data && !owner && <Message>{t.common.gone}</Message>}
        {owner && owned.length === 0 && !failed && (
          <EmptyState
            art="box"
            title={t.medicines.nothingTitle}
            accent={t.medicines.nothingAccent}
            message={isMe ? t.medicines.noneMine : t.medicines.noneFor(owner.name)}
          />
        )}
        {owner &&
          current.map((medicine, index) => {
            const row = {
              medicine,
              owner,
              members: data!.members,
              photoUri: photos[medicine.id],
              moving,
              index,
            };
            return (
              <Animated.View
                key={medicine.id}
                entering={moving ? FadeInDown.delay(index * 60) : undefined}>
                {whenNeeded.has(medicine.id) ? (
                  <AsNeededRow
                    {...row}
                    viewerId={viewerId}
                    doses={doses ?? []}
                    now={now}
                    onChanged={refresh}
                  />
                ) : (
                  <MedicineRow {...row} />
                )}
              </Animated.View>
            );
          })}
        {owner && stopped.length > 0 && (
          <>
            <Button
              label={showStopped ? t.medicines.hideStopped(stopped.length) : t.medicines.showStopped(stopped.length)}
              accessibilityLabel={(showStopped ? t.medicines.hideStoppedFor : t.medicines.showStoppedFor)(
                owner.name,
                stopped.length,
              )}
              variant="secondary"
              compact
              onPress={() => setShowStopped((shown) => !shown)}
            />
            {showStopped &&
              stopped.map((medicine, index) => (
                <MedicineRow
                  key={medicine.id}
                  medicine={medicine}
                  owner={owner}
                  members={data!.members}
                  photoUri={photos[medicine.id]}
                  moving={false}
                  index={index}
                />
              ))}
          </>
        )}
      </ScrollView>
      {owner && (
        <View style={styles.pinned}>
          <Button
            big
            label={t.medicines.add}
            accessibilityLabel={isMe ? undefined : t.medicines.addFor(owner.name)}
            icon="add"
            onPress={() =>
              router.push({ pathname: '/medicine/add', params: { groupId: group.id, memberId } })
            }
          />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: 22, paddingBottom: 16 },
  back: { alignItems: 'center' },
  grab: { width: 46, height: 5, borderRadius: 3, opacity: 0.45, marginTop: 8 },
  backButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 20 },
  title: { maxWidth: '78%' },
  pinned: { paddingHorizontal: 22, paddingVertical: 8 },
});
