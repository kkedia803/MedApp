import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { useAuth } from '@/features/auth/auth-provider';
import type { Member } from '@/features/groups/groups-api';
import { useTheme } from '@/theme/use-theme';

import { describeSchedules, formatDate, todayIn } from './date-time';
import type { Medicine } from './medicines-api';

/** The adder's name, or a fallback once they are no longer in the group. */
export function adderName(addedBy: string | null, members: Member[]): string {
  return members.find((member) => member.userId === addedBy)?.name ?? 'a former member';
}

type Props = { medicines: Medicine[]; owner: Member; members: Member[] };

/** One member's medicines, with the stopped ones folded away underneath. */
export function MedicineList({ medicines, owner, members }: Props) {
  const [showStopped, setShowStopped] = useState(false);
  const current = medicines.filter((medicine) => medicine.active);
  const stopped = medicines.filter((medicine) => !medicine.active);
  const card = (medicine: Medicine) => (
    <MedicineCard key={medicine.id} medicine={medicine} owner={owner} members={members} />
  );

  return (
    <>
      {current.map(card)}
      {stopped.length > 0 && (
        <>
          <Button
            label={`${showStopped ? 'Hide' : 'Show'} stopped medicines (${stopped.length})`}
            accessibilityLabel={`${showStopped ? 'Hide' : 'Show'} stopped medicines for ${owner.name} (${stopped.length})`}
            variant="secondary"
            onPress={() => setShowStopped((shown) => !shown)}
          />
          {showStopped && stopped.map(card)}
        </>
      )}
    </>
  );
}

type CardProps = { medicine: Medicine; owner: Member; members: Member[] };

function MedicineCard({ medicine, owner, members }: CardProps) {
  const { profile } = useAuth();
  const { colors, typography, spacing, radii } = useTheme();
  const today = todayIn(owner.timezone);

  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.surface,
      }}>
      <Message style={typography.doseName}>{`${medicine.name} · ${medicine.doseText}`}</Message>
      {!medicine.active && <Message>Stopped</Message>}
      <Message>{`For ${owner.name} · ${describeSchedules(medicine.schedules)}`}</Message>
      {owner.timezone !== profile?.timezone && (
        <Message tone="muted">{`Times are in ${owner.timezone}.`}</Message>
      )}
      {medicine.startDate > today && (
        <Message tone="muted">{`Starts ${formatDate(medicine.startDate)}`}</Message>
      )}
      {medicine.endDate && (
        <Message tone="muted">
          {`${medicine.endDate < today ? 'Ended' : 'Ends'} ${formatDate(medicine.endDate)}`}
        </Message>
      )}
      {medicine.notes && <Message tone="muted">{medicine.notes}</Message>}
      <Message tone="muted">{`Added by ${adderName(medicine.addedBy, members)}`}</Message>
      {medicine.active && (
        <Button
          label="Edit"
          accessibilityLabel={`Edit ${medicine.name} for ${owner.name}`}
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/medicine/[medicineId]/edit',
              params: { medicineId: medicine.id },
            })
          }
        />
      )}
    </View>
  );
}
