import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Message } from '@/components/message';
import { Title } from '@/components/title';
import { asNeededToday } from '@/features/doses/as-needed';
import { useDoses, useNow } from '@/features/doses/use-doses';
import type { Group } from '@/features/groups/groups-api';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/use-theme';

import { AsNeededRow, MedicineRow } from './medicine-list';
import { useGroupMedicines } from './use-group-medicines';
import { useMedicinePhotos } from './use-medicine-photos';

type Props = {
  group: Group;
  memberId: string;
  viewerId: string;
  moving: boolean;
  /** Inside another person's card: the way back to their day. */
  back?: { label: string; onPress: () => void };
};

/** One person's medicines, with what is left of each, and adding another. */
export function Medicines({ group, memberId, viewerId, moving, back }: Props) {
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const { data, failed, reload } = useGroupMedicines(group.id);
  const { data: dosed, refresh } = useDoses(group.id, viewerId);
  const doses = dosed?.doses;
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
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={[styles.pad, { gap: spacing.lg }]}>
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={back.label}
            onPress={back.onPress}
            style={styles.back}>
            <Text style={[typography.label, { color: colors.text }]}>{`← ${back.label}`}</Text>
          </Pressable>
        )}
        <Title accent={t.me.medicinesAccent} style={!back && styles.title}>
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
          current.map((medicine) => {
            const row = {
              medicine,
              owner,
              members: data!.members,
              photoUri: photos[medicine.id],
              moving,
            };
            return whenNeeded.has(medicine.id) ? (
              <AsNeededRow
                key={medicine.id}
                {...row}
                viewerId={viewerId}
                doses={doses ?? []}
                now={now}
                onChanged={refresh}
              />
            ) : (
              <MedicineRow key={medicine.id} {...row} />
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
              stopped.map((medicine) => (
                <MedicineRow
                  key={medicine.id}
                  medicine={medicine}
                  owner={owner}
                  members={data!.members}
                  photoUri={photos[medicine.id]}
                  moving={false}
                />
              ))}
          </>
        )}
      </ScrollView>
      {owner && (
        <View style={styles.pinned}>
          <Button
            big
            label={isMe ? t.medicines.add : t.medicines.addFor(owner.name)}
            icon="add"
            onPress={() =>
              router.push({ pathname: '/medicine/add', params: { groupId: group.id, memberId } })
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: 22, paddingBottom: 16 },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  title: { maxWidth: '78%' },
  pinned: { paddingHorizontal: 22, paddingVertical: 8 },
});
