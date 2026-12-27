import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSideBySide } from '@/components/use-large-text';
import { useStrings } from '@/i18n';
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
import { foodNote } from './look';
import { MedicineArt } from './medicine-art';
import { MedicineList, openMedicine } from './medicine-list';
import type { Medicine } from './medicines-api';
import { stockNotes } from './stock';
import { StockNotes } from './stock-notes';
import { useGroupMedicines } from './use-group-medicines';
import { useMedicinePhotos } from './use-medicine-photos';

export function MedicinesScreen() {
  const t = useStrings();
  return (
    <GroupTab title={t.medicines.title} accent={t.medicines.titleAccent} empty={t.medicines.empty}>
      {(group) => <GroupMedicines key={group.id} group={group} />}
    </GroupTab>
  );
}

function GroupMedicines({ group }: { group: Group }) {
  const t = useStrings();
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
      <Message tone="error">{t.medicines.loadFailed}</Message>
      <Button label={t.common.tryAgain} onPress={reload} />
    </>
  );
  if (!data) return problem || <Message tone="muted">{t.medicines.loading}</Message>;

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
  // Running low or near expiry: marked, as a low-stock alert names nobody.
  const needsLook = (member: Member) =>
    medicines.some(
      (medicine) =>
        medicine.forUserId === member.userId &&
        medicine.active &&
        stockNotes(medicine, todayIn(member.timezone, new Date(now))).some(
          (note) => note.tone !== 'normal',
        ),
    );

  return (
    <>
      {problem}
      {sorted.length > 1 && (
        <ChipRow>
          {sorted.map((member) => (
            <Chip
              key={member.userId}
              label={`${isMe(member.userId) ? t.common.you : member.name}${needsLook(member) ? ' !' : ''}`}
              accessibilityLabel={
                needsLook(member)
                  ? t.medicines.showMemberLook(member.name)
                  : t.medicines.showMember(member.name)
              }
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
          title={t.medicines.nothingTitle}
          accent={t.medicines.nothingAccent}
          message={isMe(owner.userId) ? t.medicines.noneMine : t.medicines.noneFor(owner.name)}
        />
      )}
      <Rise key={owner.userId} order={2} style={styles.list}>
        <MedicineList
          medicines={owned}
          owner={owner}
          members={members}
          hidden={due}
          heading={today.length > 0 ? t.medicines.notDueToday : undefined}
        />
      </Rise>
      <Button
        label={t.medicines.add}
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
  const t = useStrings();
  const { typography } = useTheme();
  const taken = doses.filter((dose) => dose.status === 'taken').length;
  const next = doses.find((dose) => dose.status === 'pending');
  const missed = doses.filter((dose) => dose.status === 'missed').length;

  return (
    <GradientCard>
      <View style={styles.summary}>
        <View style={styles.fill}>
          <Text style={[typography.heading, { color: onHero }]}>{t.medicines.taken(taken, doses.length)}</Text>
          <Text style={[typography.body, { color: onHero }]}>
            {next
              ? t.medicines.nextAt(formatTime(timeIn(owner.timezone, next.scheduledAt)))
              : missed
                ? t.medicines.missedToday(missed)
                : t.medicines.nothingMore}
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
  const side = useSideBySide();
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const today = todayIn(owner.timezone);
  const rows: ReactNode[] = [];
  let part: ReturnType<typeof partOfDay> | '' = '';
  for (const dose of doses) {
    const clock = timeIn(owner.timezone, dose.scheduledAt);
    if (partOfDay(clock) !== part) {
      part = partOfDay(clock);
      rows.push(<Overline key={`part ${part}`}>{t.today.parts[part]}</Overline>);
    }
    const food = foodNote(dose.food);
    const medicine = medicines.find((candidate) => candidate.id === dose.medicineId);
    rows.push(
      <Pressable
        key={dose.id}
        accessibilityRole="button"
        accessibilityLabel={t.medicines.editLabel(dose.medicine, owner.name, formatTime(clock))}
        accessibilityHint={[
          `${dose.doseText}${food ? `, ${food}` : ''}, ${t.status[dose.status]}`,
          ...(medicine ? stockNotes(medicine, today).map((note) => note.text) : []),
        ].join(', ')}
        onPress={() => openMedicine(dose.medicineId!)}>
        <Card style={[styles.row, { gap: spacing.md }, side.row]}>
          <MedicineArt
            shape={dose.shape}
            colour={dose.colour}
            photoUri={medicine && photos[medicine.id]}
          />
          <View style={[styles.fill, side.words]}>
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
