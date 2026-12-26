import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { Overline } from '@/components/section-heading';
import { useAuth } from '@/features/auth/auth-provider';
import type { Member } from '@/features/groups/groups-api';
import { useTheme } from '@/theme/use-theme';

import { describeSchedules, formatDate, todayIn } from './date-time';
import { FOOD_NOTES } from './look';
import { MedicineArt } from './medicine-art';
import type { Medicine } from './medicines-api';
import { stockNotes } from './stock';
import { StockNotes } from './stock-notes';
import { useMedicinePhotos } from './use-medicine-photos';

/** The adder's name, or a fallback once they are no longer in the group. */
export function adderName(addedBy: string | null, members: Member[]): string {
  return members.find((member) => member.userId === addedBy)?.name ?? 'a former member';
}

export const openMedicine = (medicineId: string) =>
  router.push({ pathname: '/medicine/[medicineId]/edit', params: { medicineId } });

type Props = {
  medicines: Medicine[];
  owner: Member;
  members: Member[];
  /** Current medicines already shown elsewhere. */
  hidden?: Set<string | undefined>;
  heading?: string;
};

/** One member's medicines, with the stopped ones folded away underneath. */
export function MedicineList({ medicines, owner, members, hidden, heading }: Props) {
  const [showStopped, setShowStopped] = useState(false);
  const current = medicines.filter((medicine) => medicine.active && !hidden?.has(medicine.id));
  const stopped = medicines.filter((medicine) => !medicine.active);
  const photos = useMedicinePhotos(medicines);
  const row = (medicine: Medicine) => (
    <MedicineRow
      key={medicine.id}
      medicine={medicine}
      owner={owner}
      members={members}
      photoUri={photos[medicine.id]}
    />
  );

  return (
    <>
      {heading && current.length > 0 && <Overline>{heading}</Overline>}
      {current.map(row)}
      {stopped.length > 0 && (
        <>
          <Button
            label={`${showStopped ? 'Hide' : 'Show'} stopped medicines (${stopped.length})`}
            accessibilityLabel={`${showStopped ? 'Hide' : 'Show'} stopped medicines for ${owner.name} (${stopped.length})`}
            variant="quiet"
            compact
            onPress={() => setShowStopped((shown) => !shown)}
          />
          {showStopped && stopped.map(row)}
        </>
      )}
    </>
  );
}

type RowProps = { medicine: Medicine; owner: Member; members: Member[]; photoUri?: string };

function MedicineRow({ medicine, owner, members, photoUri }: RowProps) {
  const { profile } = useAuth();
  const { colors, typography, spacing } = useTheme();
  const today = todayIn(owner.timezone);
  const stock = stockNotes(medicine, today);
  const food = medicine.food && FOOD_NOTES[medicine.food];
  const schedule = describeSchedules(medicine.schedules, undefined, medicine);
  const small = (text: string) => (
    <Message tone="muted" style={typography.caption}>
      {text}
    </Message>
  );

  const card = (
    <Card style={[styles.row, { gap: spacing.md }]}>
      <MedicineArt shape={medicine.shape} colour={medicine.colour} photoUri={photoUri} />
      <View style={styles.fill}>
        <Text style={[typography.doseName, { color: colors.text }]}>
          {`${medicine.name} · ${medicine.doseText}`}
        </Text>
        {!medicine.active && small('Stopped')}
        {small(schedule)}
        {food && small(food)}
        <StockNotes medicine={medicine} today={today} />
        {owner.timezone !== profile?.timezone && small(`Times are in ${owner.timezone}.`)}
        {medicine.startDate > today && small(`Starts ${formatDate(medicine.startDate)}`)}
        {medicine.endDate &&
          small(`${medicine.endDate < today ? 'Ended' : 'Ends'} ${formatDate(medicine.endDate)}`)}
        {medicine.notes && small(medicine.notes)}
        {medicine.addedBy !== medicine.forUserId &&
          small(`Added by ${adderName(medicine.addedBy, members)}`)}
      </View>
      {medicine.active && (
        <SymbolView
          name={{ android: 'chevron_right' }}
          size={24}
          tintColor={colors.mutedText}
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </Card>
  );

  if (!medicine.active) return card;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Edit ${medicine.name} for ${owner.name}`}
      accessibilityHint={[medicine.doseText, schedule, food, ...stock.map((note) => note.text)]
        .filter(Boolean)
        .join(', ')}
      onPress={() => openMedicine(medicine.id)}>
      {card}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
