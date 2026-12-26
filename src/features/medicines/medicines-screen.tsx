import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip, ChipRow } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { GradientCard } from '@/components/gradient-card';
import { Message } from '@/components/message';
import { Rise } from '@/components/motion';
import { ProgressRing } from '@/components/progress-ring';
import { Overline } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import { dosesToday } from '@/features/doses/dose-rules';
import type { Dose } from '@/features/doses/doses-api';
import { StatusBadge } from '@/features/doses/status-badge';
import { useDoses, useNow } from '@/features/doses/use-doses';
import { GroupTab } from '@/features/groups/group-tab';
import type { Group, Member } from '@/features/groups/groups-api';
import { partOfDay } from '@/features/today/part-of-day';
import { onHero } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { formatTime, timeIn, todayIn } from './date-time';
import { FOOD_NOTES } from './look';
import { MedicineArt } from './medicine-art';
import { MedicineList, openMedicine } from './medicine-list';
import type { Medicine } from './medicines-api';
import { stockNotes } from './stock';
import { StockNotes } from './stock-notes';
import { useGroupMedicines } from './use-group-medicines';
import { useMedicinePhotos } from './use-medicine-photos';

export function MedicinesScreen() {
  return (
    <GroupTab title="Medicines" accent="cines" empty="Create or join a group to add medicines.">
      {(group) => <GroupMedicines key={group.id} group={group} />}
    </GroupTab>
  );
}

function GroupMedicines({ group }: { group: Group }) {
  const { profile } = useAuth();
  const { data, failed, reload } = useGroupMedicines(group.id);
  const doses = useDoses(group.id, profile?.id ?? '').data?.doses;
  const now = useNow();
  const [filter, setFilter] = useState(profile?.id);
  const photos = useMedicinePhotos(data?.medicines ?? []);

  // A dose recorded on another phone (or here) changes the quantity: look again.
  const doseState = (doses ?? []).map((dose) => `${dose.id}:${dose.status}`).join(',');
  const seenDoses = useRef(doseState);
  useEffect(() => {
    if (seenDoses.current === doseState) return;
    seenDoses.current = doseState;
    reload();
  }, [doseState, reload]);

  const problem = failed && (
    <>
      <Message tone="error">{"Couldn't load medicines."}</Message>
      <Button label="Try again" onPress={reload} />
    </>
  );
  if (!data) return problem || <Message tone="muted">Loading medicines…</Message>;

  const { members, medicines } = data;
  const isMe = (userId: string) => userId === profile?.id;
  // You first, then by name.
  const sorted = [...members].sort(
    (a, b) => Number(isMe(b.userId)) - Number(isMe(a.userId)) || a.name.localeCompare(b.name),
  );
  // A chosen member who has since left falls back to the first.
  const owner = sorted.find((member) => member.userId === filter) ?? sorted[0];
  if (!owner) return problem || null;

  const owned = medicines.filter((medicine) => medicine.forUserId === owner.userId);
  const activeIds = new Set(owned.filter((medicine) => medicine.active).map((medicine) => medicine.id));
  const today = dosesToday(doses ?? [], owner.userId, owner.timezone, now).filter(
    (dose) => dose.medicineId !== undefined && activeIds.has(dose.medicineId),
  );
  const due = new Set(today.map((dose) => dose.medicineId));

  return (
    <>
      {problem}
      {sorted.length > 1 && (
        <ChipRow>
          {sorted.map((member) => (
            <Chip
              key={member.userId}
              label={isMe(member.userId) ? 'You' : member.name}
              accessibilityLabel={`Show ${member.name}'s medicines`}
              checked={member.userId === owner.userId}
              onPress={() => setFilter(member.userId)}
            />
          ))}
        </ChipRow>
      )}

      {today.length > 0 && <Summary owner={owner} doses={today} />}
      {today.length > 0 && <DoseList owner={owner} doses={today} medicines={owned} photos={photos} />}

      {owned.length === 0 && !failed && (
        <EmptyState
          art="box"
          title="Nothing here yet"
          accent="yet"
          message={isMe(owner.userId) ? 'You have no medicines yet.' : `No medicines for ${owner.name} yet.`}
        />
      )}
      <Rise key={owner.userId} order={2} style={styles.list}>
        <MedicineList
          medicines={owned}
          owner={owner}
          members={members}
          hidden={due}
          heading={today.length > 0 ? 'Not due today' : undefined}
        />
      </Rise>
      <Button
        label="Add medicine"
        icon="add"
        onPress={() =>
          router.push({
            pathname: '/medicine/add',
            params: { groupId: group.id, memberId: owner.userId },
          })
        }
      />
    </>
  );
}

function Summary({ owner, doses }: { owner: Member; doses: Dose[] }) {
  const { typography } = useTheme();
  const taken = doses.filter((dose) => dose.status === 'taken').length;
  const next = doses.find((dose) => dose.status === 'pending');
  const missed = doses.filter((dose) => dose.status === 'missed').length;

  return (
    <GradientCard>
      <View style={styles.summary}>
        <View style={styles.fill}>
          <Text style={[typography.heading, { color: onHero }]}>{`${taken} of ${doses.length} taken`}</Text>
          <Text style={[typography.body, { color: onHero }]}>
            {next
              ? `Next at ${formatTime(timeIn(owner.timezone, next.scheduledAt))}`
              : missed
                ? `${missed} missed today`
                : 'Nothing more today'}
          </Text>
        </View>
        <ProgressRing size={72} stroke={8} progress={taken / doses.length} color={onHero} track="rgba(255,255,255,0.25)" />
      </View>
    </GradientCard>
  );
}

type DoseListProps = {
  owner: Member;
  doses: Dose[];
  medicines: Medicine[];
  /** Photo links by medicine id. */
  photos: Record<string, string>;
};

function DoseList({ owner, doses, medicines, photos }: DoseListProps) {
  const { colors, typography, spacing } = useTheme();
  const today = todayIn(owner.timezone);
  const rows: ReactNode[] = [];
  let part = '';
  for (const dose of doses) {
    const clock = timeIn(owner.timezone, dose.scheduledAt);
    if (partOfDay(clock) !== part) {
      part = partOfDay(clock);
      rows.push(<Overline key={`part ${part}`}>{part}</Overline>);
    }
    const food = dose.food && FOOD_NOTES[dose.food];
    const medicine = medicines.find((candidate) => candidate.id === dose.medicineId);
    rows.push(
      <Pressable
        key={dose.id}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${dose.medicine} for ${owner.name}, ${formatTime(clock)}`}
        accessibilityHint={[
          `${dose.doseText}${food ? `, ${food}` : ''}, ${dose.status}`,
          ...(medicine ? stockNotes(medicine, today).map((note) => note.text) : []),
        ].join(', ')}
        onPress={() => openMedicine(dose.medicineId!)}>
        <Card style={[styles.row, { gap: spacing.md }]}>
          <MedicineArt
            shape={dose.shape}
            colour={dose.colour}
            photoUri={medicine && photos[medicine.id]}
          />
          <View style={styles.fill}>
            <Text style={[typography.doseName, { color: colors.text }]}>
              {`${dose.medicine} · ${dose.doseText}`}
            </Text>
            <Message tone="muted" style={typography.caption}>
              {`${formatTime(clock)}${food ? ` · ${food}` : ''}`}
            </Message>
            {medicine && <StockNotes medicine={medicine} today={today} />}
          </View>
          <StatusBadge status={dose.status} />
        </Card>
      </Pressable>,
    );
  }
  return <Rise order={1} style={styles.list}>{rows}</Rise>;
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
