import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { useLargeText } from '@/components/use-large-text';
import { useAsNeeded, type AsNeededInput } from '@/features/doses/as-needed';
import type { Member } from '@/features/groups/groups-api';
import { strings, useStrings } from '@/i18n';
import { useInks, useTheme } from '@/theme/use-theme';

import { formatDate, shortSchedule, todayIn } from './date-time';
import { foodNote } from './look';
import { MedicineArt } from './medicine-art';
import type { Medicine } from './medicines-api';
import { daysLeft, doseAmount, stockLevel, stockNotes } from './stock';
import { StockBar } from './stock-bar';

/** The bar is full at this many days, or doses of an as-needed medicine, left. */
export const FULL_BAR = 30;

/** The adder's name, or a fallback when you share no group with them (or they are gone). */
export function adderName(addedBy: string | null, members: Member[]): string {
  return members.find((member) => member.userId === addedBy)?.name ?? strings().common.someoneElse;
}

export const openMedicine = (medicineId: string) =>
  router.push({ pathname: '/medicine/[medicineId]/edit', params: { medicineId } });

/** How much of the bar to fill; null when there is nothing to draw. */
export function stockShare(medicine: Medicine, today: string): number | null {
  const { quantity, active } = medicine;
  if (quantity === null || !active) return null;
  const left =
    medicine.repeatKind === 'as_needed'
      ? Math.floor(Math.round(quantity * 100) / Math.round(doseAmount(medicine.doseText) * 100))
      : daysLeft(quantity, medicine, today);
  return left === null ? null : Math.min(left / FULL_BAR, 1);
}

type RowProps = {
  medicine: Medicine;
  owner: Member;
  members: Member[];
  photoUri?: string;
  moving: boolean;
  /** False for someone who may only view: the row opens nothing. */
  canEdit?: boolean;
};

/** What a row says about a medicine, and how to read it out. */
function useWords({ medicine, owner, members }: Pick<RowProps, 'medicine' | 'owner' | 'members'>) {
  const t = useStrings();
  const today = todayIn(owner.timezone);
  const notes = stockNotes(medicine, today);
  // The quantity has its own place, beside the bar.
  const quantity = medicine.quantity === null ? undefined : notes[0];
  const rest = quantity ? notes.slice(1) : notes;
  const schedule = shortSchedule(medicine.schedules, medicine);
  const extra = [
    !medicine.active && t.medicines.stopped,
    medicine.startDate > today && t.medicines.starts(formatDate(medicine.startDate)),
    medicine.endDate &&
      (medicine.endDate < today ? t.medicines.ended : t.medicines.ends)(formatDate(medicine.endDate)),
    medicine.addedBy !== medicine.forUserId &&
      t.medicines.addedBy(adderName(medicine.addedBy, members)),
  ].filter(Boolean) as string[];
  const level = stockLevel(medicine, today);
  return {
    quantity,
    rest,
    schedule,
    extra,
    low: level === 'low' || level === 'out',
    share: stockShare(medicine, today),
    hint: [medicine.doseText, schedule, foodNote(medicine.food), ...notes.map((note) => note.text)]
      .filter(Boolean)
      .join(', '),
  };
}

function Bar({ words, moving }: { words: ReturnType<typeof useWords>; moving: boolean }) {
  return words.share === null ? null : (
    <StockBar fill={words.share} low={words.low} moving={moving} />
  );
}

/** When it is taken on the left, how much is left on the right. */
function Lines({ words }: { words: ReturnType<typeof useWords> }) {
  const { colors, typography } = useTheme();
  const inks = useInks();
  const large = useLargeText();
  const { quantity, rest, schedule, extra, low } = words;
  const urgent = (text: string) => (
    <View key={text} style={styles.urgent}>
      <SymbolView
        name={{ android: 'warning' }}
        size={16}
        tintColor={inks.lowInk}
        importantForAccessibility="no-hide-descendants"
      />
      <Text style={[typography.caption, styles.bold, { color: inks.lowInk }]}>{text}</Text>
    </View>
  );

  return (
    <>
      <View style={[styles.split, large && styles.wrap]}>
        <Message style={[typography.caption, styles.fill]}>{schedule}</Message>
        {quantity &&
          (low || quantity.tone !== 'normal' ? (
            urgent(quantity.text)
          ) : (
            <Text style={[typography.caption, { color: colors.text }]}>{quantity.text}</Text>
          ))}
      </View>
      {rest.map((note) =>
        note.tone === 'normal' ? (
          <Message key={note.text} style={typography.caption}>
            {note.text}
          </Message>
        ) : (
          urgent(note.text)
        ),
      )}
      {extra.map((line) => (
        <Message key={line} style={typography.caption}>
          {line}
        </Message>
      ))}
    </>
  );
}

/** One medicine. Tapping one that is still taken opens it for editing. */
export function MedicineRow(props: RowProps) {
  const { medicine, owner, photoUri, moving, canEdit = true } = props;
  const t = useStrings();
  const { colors, typography } = useTheme();
  const words = useWords(props);
  const large = useLargeText();

  const body = (
    <View style={[styles.row, large && styles.wrap]}>
      <MedicineArt
        shape={medicine.shape}
        colour={medicine.colour}
        photoUri={photoUri}
        size={66}
      />
      <View style={[styles.words, large && styles.wide]}>
        <Text style={[typography.rowName, { color: colors.text }]}>{medicine.name}</Text>
        <Bar words={words} moving={moving} />
        <Lines words={words} />
      </View>
    </View>
  );

  if (!medicine.active) return <Card>{body}</Card>;
  if (!canEdit) {
    return (
      <View accessible accessibilityLabel={`${medicine.name}, ${words.hint}`} style={styles.tappable}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.medicines.editLabel(medicine.name, owner.name)}
      accessibilityHint={words.hint}
      onPress={() => openMedicine(medicine.id)}
      style={styles.tappable}>
      {body}
    </Pressable>
  );
}

/** A medicine taken only when needed: its row, with Take now on it. */
export function AsNeededRow(props: RowProps & Omit<AsNeededInput, 'medicine' | 'owner' | 'members'>) {
  const { medicine, owner, photoUri, moving, canEdit = true } = props;
  const t = useStrings();
  const { colors, typography, spacing } = useTheme();
  const words = useWords(props);
  const actions = useAsNeeded(props);
  const { busy, last, undo, context, summary, problem, asking } = actions;

  return (
    <Card style={{ gap: spacing.sm }}>
      <Pressable
        accessibilityRole={canEdit ? 'button' : undefined}
        accessibilityLabel={canEdit ? t.medicines.editLabel(medicine.name, owner.name) : medicine.name}
        accessibilityHint={words.hint}
        disabled={!canEdit}
        onPress={() => openMedicine(medicine.id)}
        style={styles.row}>
        <MedicineArt shape={medicine.shape} colour={medicine.colour} photoUri={photoUri} size={48} />
        <View style={styles.words}>
          <Text style={[typography.doseName, { color: colors.text }]}>{medicine.name}</Text>
          <Message style={typography.caption}>{medicine.doseText}</Message>
          <Bar words={words} moving={moving} />
          <Lines words={words} />
          <Message tone="muted" style={typography.caption}>
            {summary}
          </Message>
        </View>
      </Pressable>
      {asking ? (
        actions.confirmation
      ) : !canEdit ? null : (
        <View style={[styles.split, styles.wrap]}>
          <View style={styles.grow}>
            <Button
              label={busy ? t.common.saving : t.asNeeded.takeNow}
              accessibilityLabel={t.asNeeded.takeNowLabel(context)}
              icon="check"
              compact
              busy={busy}
              onPress={actions.takeNow}
            />
          </View>
          {undo && (
            <Button
              label={t.common.undo}
              accessibilityLabel={t.asNeeded.undoLabel(context)}
              variant="quiet"
              compact
              disabled={busy}
              onPress={() => actions.takeBack(last)}
            />
          )}
        </View>
      )}
      {problem && <Message tone="error">{problem}</Message>}
    </Card>
  );
}

const styles = StyleSheet.create({
  tappable: { minHeight: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  words: { flex: 1, gap: 4 },
  wide: { minWidth: '100%' },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wrap: { flexWrap: 'wrap' },
  fill: { flexGrow: 1, flexShrink: 1 },
  grow: { flexGrow: 1 },
  urgent: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  bold: { fontWeight: '700' },
});
