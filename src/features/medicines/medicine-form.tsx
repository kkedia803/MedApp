import { useEffect, useState } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip, ChipRow } from '@/components/chip';
import { ConfirmAction } from '@/components/confirm-action';
import { LabeledField } from '@/components/labeled-field';
import { GradientCard } from '@/components/gradient-card';
import { IconButton } from '@/components/icon-button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Float, Rise } from '@/components/motion';
import { Overline } from '@/components/section-heading';
import { useDiscardGuard } from '@/components/use-discard-guard';
import { closeModal } from '@/features/groups/close-modal';
import type { Group, Member } from '@/features/groups/groups-api';
import { requestReminderSync } from '@/features/reminders/events';
import { useTheme } from '@/theme/use-theme';

import { describeSchedules, todayIn } from './date-time';
import { DateField } from './date-field';
import { stepDose } from './dose-text';
import { FOOD_NAMES, FOODS } from './look';
import { LookPicker } from './look-picker';
import { MedicineArt } from './medicine-art';
import { adderName } from './medicine-list';
import { type MedicineErrors, type MedicineValues, validateMedicine } from './medicine-values';
import {
  addMedicine,
  type Medicine,
  newMedicineId,
  setMedicineStock,
  stopMedicine,
  updateMedicine,
} from './medicines-api';
import { removePhoto, uploadPhoto } from './photo-api';
import { photoProblemText } from './photo-error';
import { PhotoPicker } from './photo-picker';
import { MAX_EVERY, MIN_EVERY, REPEAT_KINDS } from './repeat';
import { ScheduleEditor } from './schedule-editor';
import { useMedicinePhotos } from './use-medicine-photos';

type Props = {
  title: string;
  group: Group;
  members: Member[];
  initial: MedicineValues;
  /** Left out when adding. */
  medicine?: Medicine;
};

const close = () => closeModal('/medicines');

/** What happens to the photo when the medicine is saved. */
type PhotoChange = { kind: 'keep' } | { kind: 'new'; uri: string } | { kind: 'remove' };

/** Adding goes in three steps; each checks its own fields before the next. */
const STEPS = [
  { title: 'Add medicine', accent: 'medicine' },
  { title: 'When is it due?', accent: 'due?' },
  { title: 'Check the details', accent: 'details' },
];

const REPEAT_LABELS = {
  weekly: 'Days of the week',
  interval: 'Every few days',
  monthly: 'Monthly',
  as_needed: 'Only when needed',
};

const FOOD_LABELS = { before: 'Before food', after: 'After food', any: 'Food at any time' };

function saveProblem(error: unknown, adding: boolean, owner: string): string {
  switch ((error as { code?: string }).code) {
    case '42501':
      return "You're no longer a member of this group.";
    case '23503':
      return `${owner} is no longer in this group.`;
    case 'PT404':
      return 'This medicine is no longer available.';
    case 'PT409':
      return adding
        ? 'This medicine may already be saved. Close and check Medicines.'
        : 'This medicine has been stopped.';
    default:
      return adding ? "Couldn't save the medicine." : "Couldn't save changes.";
  }
}

/** Add and edit share this. Who a medicine is for is chosen only when adding. */
export function MedicineForm({ title, group, members, initial, medicine }: Props) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<MedicineErrors>({});
  const [busy, setBusy] = useState<'save' | 'stop' | null>(null);
  const [failure, setFailure] = useState<string>();
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [stopFailed, setStopFailed] = useState(false);
  const [done, setDone] = useState(false);
  // Kept for the life of the form, so that saving again cannot add it twice.
  const [newId] = useState(newMedicineId);
  const [step, setStep] = useState(0);
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
  /** Set once the medicine is saved but its photo was not. */
  const [savedNote, setSavedNote] = useState<string>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const storedPhoto = useMedicinePhotos(medicine ? [medicine] : [])[medicine?.id ?? ''];
  const { colors, spacing, typography } = useTheme();
  const adding = !medicine;
  const owner = members.find((member) => member.userId === values.forUserId);
  const ownerName = owner?.name ?? 'This member';

  useDiscardGuard(
    !done && !savedNote && (JSON.stringify(values) !== JSON.stringify(initial) || photo.kind !== 'keep'),
  );

  // What the form shows as the photo: the one just chosen, else the stored one.
  const photoUri =
    photo.kind === 'new' ? photo.uri : photo.kind === 'keep' ? storedPhoto : undefined;
  const hasPhoto = photo.kind === 'new' || (photo.kind === 'keep' && !!medicine?.photoKey);

  // After the render that lifts the discard guard above.
  useEffect(() => {
    if (done) close();
  }, [done]);

  // Android's back button goes to the step before, not out of the form.
  useEffect(() => {
    if (step === 0) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      // Not while saving: the outcome is shown on this step.
      if (!busy) setStep((current) => current - 1);
      return true;
    });
    return () => listener.remove();
  }, [step, busy]);

  function next() {
    const found = validateMedicine(values).errors ?? {};
    const here =
      step === 0
        ? { ...(found.name && { name: found.name }), ...(found.doseText && { doseText: found.doseText }) }
        : { ...(found.times && { times: found.times }) };
    setErrors(here);
    if (Object.keys(here).length > 0) {
      AccessibilityInfo.announceForAccessibility('Check the highlighted fields');
      return;
    }
    setStep((current) => current + 1);
  }

  function set(changes: Partial<MedicineValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setErrors({});
  }

  function chooseOwner(userId: string) {
    const next = members.find((member) => member.userId === userId);
    // "Today" can be a different date for them; a date the person picked stays.
    const startedToday = owner && values.startDate === todayIn(owner.timezone);
    set({
      forUserId: userId,
      ...(next && startedToday && { startDate: todayIn(next.timezone) }),
    });
  }

  async function save() {
    const result = validateMedicine(values);
    setErrors(result.errors ?? {});
    setFailure(undefined);
    if (!result.input) {
      AccessibilityInfo.announceForAccessibility('Check the highlighted fields');
      return;
    }

    setBusy('save');
    const id = medicine?.id ?? newId;
    try {
      if (medicine) await updateMedicine(medicine.id, result.input);
      else await addMedicine(newId, group.id, values.forUserId, result.input);
    } catch (error) {
      setFailure(saveProblem(error, !medicine, ownerName));
      setBusy(null);
      return;
    }
    // The medicine and its times are saved, so the reminders follow them now, whatever
    // happens to the quantity or the photo below.
    requestReminderSync();

    // Each field is written only if it was changed: saving an edit must not put back a
    // quantity that recorded doses have taken down since this form opened.
    const quantityChanged = medicine
      ? values.quantity.trim() !== initial.quantity.trim()
      : result.input.quantity !== null;
    const expiryChanged = medicine
      ? values.expiryDate !== initial.expiryDate
      : result.input.expiryDate !== null;
    const notes: string[] = [];
    if (quantityChanged || expiryChanged) {
      try {
        await setMedicineStock(id, result.input.quantity, result.input.expiryDate, {
          quantity: quantityChanged,
          expiryDate: expiryChanged,
        });
        // Low-stock and expiry alerts follow these.
        requestReminderSync();
      } catch {
        notes.push("Couldn't save the quantity or expiry date. Set them again by editing the medicine.");
      }
    }
    try {
      if (photo.kind === 'new') await uploadPhoto(id, photo.uri);
      else if (photo.kind === 'remove') await removePhoto(id);
    } catch (error) {
      notes.push(
        photo.kind === 'remove'
          ? "Couldn't remove the photo, so people in your group can still see it. Try again by editing the medicine."
          : `${photoProblemText(error)} Add the photo again by editing the medicine.`,
      );
    }
    if (notes.length > 0) {
      AccessibilityInfo.announceForAccessibility('Medicine saved, with a problem');
      setSavedNote(`Saved. ${notes.join(' ')}`);
      setBusy(null);
      return;
    }
    AccessibilityInfo.announceForAccessibility('Medicine saved');
    setDone(true);
  }

  async function stop(id: string) {
    setBusy('stop');
    setStopFailed(false);
    try {
      await stopMedicine(id);
      requestReminderSync();
      AccessibilityInfo.announceForAccessibility('Medicine stopped');
      setDone(true);
    } catch {
      setStopFailed(true);
      setBusy(null);
    }
  }

  const locked = busy !== null || savedNote !== undefined;
  const shows = (section: number) => !adding || step === section;

  const who = adding && (
    <ChipRow>
      <Message tone="muted">For</Message>
      {members.map((member) => (
        <Chip
          key={member.userId}
          label={member.name}
          accessibilityLabel={`For ${member.name}`}
          checked={member.userId === values.forUserId}
          disabled={locked}
          onPress={() => chooseOwner(member.userId)}
        />
      ))}
    </ChipRow>
  );

  const counted = values.repeatKind === 'interval' || values.repeatKind === 'monthly';

  const what = (
    <>
      <GradientCard style={{ gap: spacing.md }}>
        <Float style={styles.art}>
          <MedicineArt
            shape={values.shape}
            colour={values.colour}
            photoUri={photoUri}
            size={photoUri || values.shape ? 140 : 96}
          />
        </Float>
        <LabeledField
          label="Medicine name"
          value={values.name}
          onChangeText={(name) => set({ name })}
          accessibilityHint={errors.name}
          maxLength={100}
          editable={!locked}
        />
      </GradientCard>
      {errors.name && <Message tone="error">{errors.name}</Message>}
      <PhotoPicker
        hasPhoto={hasPhoto}
        disabled={locked}
        onChoose={(uri) => setPhoto({ kind: 'new', uri })}
        onRemove={() => setPhoto(medicine?.photoKey ? { kind: 'remove' } : { kind: 'keep' })}
        onPreparing={setPhotoBusy}
      />
      {who}
      <LookPicker value={values} onChange={set} disabled={locked} />
      <View style={[styles.stepper, { gap: spacing.sm }]}>
        <IconButton
          icon="remove"
          label="Decrease dose"
          onPress={() => !locked && set({ doseText: stepDose(values.doseText, -1, values.shape) })}
        />
        <View style={styles.fill}>
          <LabeledField
            label="Dose"
            value={values.doseText}
            onChangeText={(doseText) => set({ doseText })}
            placeholder="For example 1 tablet"
            maxLength={100}
            editable={!locked}
          />
        </View>
        <IconButton
          icon="add"
          label="Increase dose"
          onPress={() => !locked && set({ doseText: stepDose(values.doseText, 1, values.shape) })}
        />
      </View>
      {errors.doseText && <Message tone="error">{errors.doseText}</Message>}
    </>
  );

  const when = (
    <>
      <Overline>How often</Overline>
      <ChipRow>
        {REPEAT_KINDS.map((kind) => (
          <Chip
            key={kind}
            label={REPEAT_LABELS[kind]}
            checked={values.repeatKind === kind}
            disabled={locked}
            onPress={() => set({ repeatKind: kind })}
          />
        ))}
      </ChipRow>
      {values.repeatKind === 'interval' && (
        <View style={[styles.stepper, { gap: spacing.sm }]}>
          <IconButton
            icon="remove"
            label="Fewer days between doses"
            onPress={() =>
              !locked && set({ repeatEvery: Math.max(MIN_EVERY, values.repeatEvery - 1) })
            }
          />
          <Message style={[styles.fill, styles.centre, typography.doseName]}>
            {`Every ${values.repeatEvery} days`}
          </Message>
          <IconButton
            icon="add"
            label="More days between doses"
            onPress={() =>
              !locked && set({ repeatEvery: Math.min(MAX_EVERY, values.repeatEvery + 1) })
            }
          />
        </View>
      )}
      {counted && (
        <>
          <DateField
            label="First day"
            value={values.startDate}
            onChange={(startDate) => set({ startDate })}
            disabled={locked}
          />
          {values.repeatKind === 'monthly' && (
            <Message tone="muted">
              {Number(values.startDate.slice(8)) > 28
                ? `On day ${Number(values.startDate.slice(8))} of each month, or the last day of a shorter month.`
                : `On day ${Number(values.startDate.slice(8))} of each month.`}
            </Message>
          )}
        </>
      )}
      {values.repeatKind === 'as_needed' ? (
        <Message tone="muted">
          {"No set times and no reminders. Record it with Take now when it's taken."}
        </Message>
      ) : (
        <ScheduleEditor
        weekdays={values.repeatKind === 'weekly'}
        times={values.times}
        onChange={(times) => set({ times })}
        errors={errors.times}
        timeZoneNote={owner && `Times are in ${owner.name}'s time zone, ${owner.timezone}.`}
        disabled={locked}
      />
      )}
      <Overline>Food</Overline>
      <ChipRow>
        {FOODS.map((food) => (
          <Chip
            key={food}
            label={FOOD_NAMES[food]}
            accessibilityLabel={FOOD_LABELS[food]}
            checked={values.food === food}
            disabled={locked}
            grow
            onPress={() => set({ food })}
          />
        ))}
      </ChipRow>
    </>
  );

  const summary = adding && (
    <Card style={[styles.stepper, { gap: spacing.md }]}>
      <MedicineArt shape={values.shape} colour={values.colour} photoUri={photoUri} size={64} />
      <View style={styles.fill}>
        <Text style={[typography.doseName, { color: colors.text }]}>
          {`${values.name.trim()} · ${values.doseText.trim()}`}
        </Text>
        <Message tone="muted">{`For ${ownerName}`}</Message>
        <Message tone="muted">
          {describeSchedules(
            values.times.flatMap((row) =>
              row.time ? [{ time: row.time, days: row.everyDay ? [] : row.days }] : [],
            ),
            undefined,
            values,
          )}
        </Message>
        {values.food && <Message tone="muted">{FOOD_LABELS[values.food]}</Message>}
      </View>
    </Card>
  );

  const rest = (
    <>
      {/* Counted repeats ask for it with the times, as the days follow from it. */}
      {!counted && (
        <DateField
          label="Starts"
          value={values.startDate}
          onChange={(startDate) => set({ startDate })}
          disabled={locked}
        />
      )}
      <DateField
        label="Ends"
        value={values.endDate}
        onChange={(endDate) => set({ endDate })}
        onClear={() => set({ endDate: null })}
        earliest={values.startDate}
        error={errors.endDate}
        disabled={locked}
      />
      <LabeledField
        label="Notes (optional)"
        value={values.notes}
        onChangeText={(notes) => set({ notes })}
        maxLength={500}
        multiline
        editable={!locked}
      />
      <Overline>Stock</Overline>
      <LabeledField
        label="Quantity left (optional)"
        value={values.quantity}
        onChangeText={(quantity) => set({ quantity })}
        keyboardType="decimal-pad"
        placeholder="For example 30"
        help="Counts down by itself as doses are recorded as taken."
        error={errors.quantity}
        maxLength={8}
        editable={!locked}
      />
      <DateField
        label="Expiry"
        value={values.expiryDate}
        onChange={(expiryDate) => set({ expiryDate })}
        onClear={() => set({ expiryDate: null })}
        disabled={locked}
      />
      <Message tone="muted">{`Everyone in ${group.name} can see this medicine.`}</Message>
      {savedNote && <Message tone="error">{savedNote}</Message>}
      {failure && <Message tone="error">{failure}</Message>}
    </>
  );

  const last = !adding || step === STEPS.length - 1;
  const header = adding ? STEPS[step] : { title, accent: 'medicine' };

  return (
    <ModalFrame
      title={header.title}
      accent={header.accent}
      subtitle={adding ? `Step ${step + 1} of ${STEPS.length}` : undefined}
      onClose={close}
      footer={
        savedNote ? (
          <Button label="Done" onPress={close} />
        ) : last ? (
          <>
            <Button
              label={busy === 'save' ? 'Saving medicine…' : failure ? 'Try again' : 'Save medicine'}
              busy={busy === 'save'}
              disabled={busy === 'stop' || photoBusy}
              onPress={save}
            />
            {adding && (
              <Button label="Back" variant="link" compact disabled={locked} onPress={() => setStep(1)} />
            )}
          </>
        ) : (
          <>
            <Button label="Continue" onPress={next} />
            {step > 0 && <Button label="Back" variant="link" compact onPress={() => setStep(step - 1)} />}
          </>
        )
      }>
      {medicine && (
        <Card>
          <Message>{`For ${ownerName}`}</Message>
          <Message tone="muted">{`Added by ${adderName(medicine.addedBy, members)}`}</Message>
        </Card>
      )}
      <Rise key={step} style={{ gap: spacing.lg }}>
        {shows(0) && what}
        {shows(1) && when}
        {adding && step === 2 && summary}
        {shows(2) && rest}
      </Rise>

      {medicine && (
        <>
          {confirmingStop && (
            <ConfirmAction
              title={`Stop ${medicine.name}?`}
              accent={`${medicine.name}?`}
              message={`Stop future reminders for ${medicine.name}? Earlier records are kept. Unsaved changes are not saved.`}
              cancelLabel="Keep medicine"
              confirmLabel="Stop medicine"
              busyLabel="Stopping…"
              busy={busy === 'stop'}
              error={stopFailed ? "Couldn't stop the medicine. Try again." : undefined}
              onCancel={() => {
                setConfirmingStop(false);
                setStopFailed(false);
              }}
              onConfirm={() => stop(medicine.id)}
            />
          )}
          {!confirmingStop && (
            <Button
              label="Stop medicine"
              variant="destructive"
              disabled={locked}
              onPress={() => setConfirmingStop(true)}
            />
          )}
        </>
      )}
    </ModalFrame>
  );
}

const styles = StyleSheet.create({
  art: { alignSelf: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  centre: { textAlign: 'center' },
});
