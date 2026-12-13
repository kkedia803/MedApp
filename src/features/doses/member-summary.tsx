import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { GradientCard } from '@/components/gradient-card';
import { Message } from '@/components/message';
import { useAuth } from '@/features/auth/auth-provider';
import type { Member } from '@/features/groups/groups-api';
import { formatTime, timeIn } from '@/features/medicines/date-time';
import { onCoral } from '@/theme';
import { useTheme } from '@/theme/use-theme';

import { dosesToday } from './dose-rules';
import type { Dose } from './doses-api';
import { useNow } from './use-doses';

/** Someone's day in a line, and for another member a way to nudge about what they missed. */
export function MemberSummary({ member, doses }: { member: Member; doses: Dose[] }) {
  const { profile } = useAuth();
  const { typography } = useTheme();
  const now = useNow();
  const today = dosesToday(doses, member.userId, member.timezone, now);
  if (today.length === 0) return null;
  const taken = today.filter((dose) => dose.status === 'taken').length;
  const missed = member.userId === profile?.id ? undefined : today.find((dose) => dose.status === 'missed');

  return (
    <>
      <Message tone="muted" style={styles.centre}>{`${taken} of ${today.length} taken today`}</Message>
      {missed && (
        <GradientCard tone="coral">
          <Message style={[typography.heading, { color: onCoral }]}>{`Missed ${missed.medicine}`}</Message>
          <Message style={{ color: onCoral }}>
            {`Due at ${formatTime(timeIn(member.timezone, missed.scheduledAt))}`}
          </Message>
          <Button
            label="Nudge or WhatsApp"
            accessibilityLabel={`Send ${member.name} a nudge`}
            variant="onHero"
            compact
            onPress={() =>
              router.push({ pathname: '/dose/[doseId]/nudge', params: { doseId: missed.id } })
            }
          />
        </GradientCard>
      )}
    </>
  );
}

const styles = StyleSheet.create({ centre: { textAlign: 'center' } });
