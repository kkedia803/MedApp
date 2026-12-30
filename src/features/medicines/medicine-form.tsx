import { useEffect, useState } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, Text, View } from 'react-native';

import { strings, useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip, ChipRow } from '@/components/chip';
import { ConfirmAction } from '@/components/confirm-action';
import { LabeledField } from '@/components/labeled-field';
import { IconButton } from '@/components/icon-button';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Float, Rise } from '@/components/motion';
import { Overline } from '@/components/section-heading';
import { useDiscardGuard } from '@/components/use-discard-guard';
import { useAuth } from '@/features/auth/auth-provider';
import { closeModal } from '@/features/groups/close-modal';
import { useGroups } from '@/features/groups/groups-provider';
import { type Circle, groupsSeeing, listNames, type Person } from '@/features/permissions/circle';
import { requestReminderSync } from '@/features/reminders/events';
import { useTheme } from '@/theme/use-theme';

import { describeSchedules, todayIn } from './date-time';
import { DateField } from './date-field';
import { stepDose } from './dose-text';
import { FOODS } from './look';
import { LookPicker } from './look-picker';
import { sameName } from './duplicates';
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
  circle: Circle;
  /** Who it can be for: chosen only when adding, the owner alone when editing. */
  choices: Person[];
  /** Their medicines, to warn when adding one they already have. */
  others?: Medicine[];
  initial: MedicineValues;
  /** Left out when adding. */
  medicine?: Medicine;
};

const close = () => closeModal('/medicines');

/** What happens to the photo when the medicine is saved. */
type PhotoChange = { kind: 'keep' } | { kind: 'new'; uri: string } | { kind: 'remove' };

function saveProblem(error: unknown, adding: boolean, owner: string): string {
  const { form } = strings();
  const { code, details } = error as { code?: string; details?: string };
  if (details === 'view-only') return adding ? form.cannotAdd(owner) : form.viewOnly(owner);
  switch (code) {
    case '42501':
      return form.notMember;
    case '23503':
      return form.ownerGone(owner);
    case 'PT404':
      return form.unavailable;
    case 'PT409':
      return adding ? form.maybeSaved : form.stoppedAlready;
    case 'PT426':
      return form.updateApp;
    default:
      return adding ? form.saveNewFailed : form.saveFailed;
  }
}

/** Add and edit share this. Who a medicine is for is chosen only when adding. */
export function MedicineForm({ title, circle, choices, others = [], initial, medicine }: Props) {
  const t = useStrings();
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
  const { profile } = useAuth();
  const adding = !medicine;
  const members = circle.people;
  const owner = members.find((member) => member.userId === values.forUserId);
  const ownerName = owner?.name ?? t.form.thisMember;
  const { groups } = useGroups();
  // Which of the groups you are in will see it, by name.
  const seenIn = listNames(
    groupsSeeing(circle, values.forUserId, medicine?.groupId).flatMap(
      (id) => groups?.find((group) => group.id === id)?.name ?? [],
    ),
    t.dates.and,
  );
  const own = values.forUserId === circle.viewerId;
  const seenBy = own
    ? seenIn
      ? t.form.seenBy(seenIn)
      : t.form.onlyYou
    : t.form.seenByTheirs(ownerName, seenIn);
  const twin =
    adding &&
    values.name.trim() !== '' &&
    others.some(
      (each) => each.forUserId === values.forUserId && each.active && sameName(each.name, values.name),
    );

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
      AccessibilityInfo.announceForAccessibility(t.form.checkFields);
      return;
    }
    setStep((current) => current + 1);
  }

  function set(changes: Partial<MedicineValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setErrors({});
  }

  function chooseOwner(userId: string) {
    const next = choices.find((member) => member.userId === userId);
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
      AccessibilityInfo.announceForAccessibility(t.form.checkFields);
      return;
    }

    setBusy('save');
    const id = medicine?.id ?? newId;
    try {
      if (medicine) await updateMedicine(medicine.id, result.input);
      else await addMedicine(newId, values.forUserId, result.input);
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
        notes.push(t.form.stockFailed);
      }
    }
    try {
      if (photo.kind === 'new') await uploadPhoto(id, photo.uri);
      else if (photo.kind === 'remove') await removePhoto(id);
    } catch (error) {
      notes.push(
        photo.kind === 'remove'
          ? t.form.photoRemoveFailed
          : t.form.photoFailed(photoProblemText(error)),
      );
    }
    if (notes.length > 0) {
      AccessibilityInfo.announceForAccessibility(t.form.announceProblem);
      setSavedNote(t.form.savedWith(notes.join(' ')));
      setBusy(null);
      return;
    }
    AccessibilityInfo.announceForAccessibility(t.form.announceSaved);
    setDone(true);
  }

  async function stop(id: string) {
    setBusy('stop');
    setStopFailed(false);
    try {
      await stopMedicine(id);
      requestReminderSync();
      AccessibilityInfo.announceForAccessibility(t.form.announceStopped);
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
      <Message tone="muted">{t.form.for}</Message>
      {choices.map((member) => (
        <Chip
          key={member.userId}
          label={member.name}
          accessibilityLabel={t.form.forMember(member.name)}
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
      <View style={{ gap: spacing.md }}>
        <Float style={styles.art}>
          <MedicineArt
            shape={values.shape}
            colour={values.colour}
            photoUri={photoUri}
            size={photoUri || values.shape ? 140 : 96}
          />
        </Float>
        <LabeledField
          label={t.form.name}
          value={values.name}
          onChangeText={(name) => set({ name })}
          accessibilityHint={errors.name}
          maxLength={100}
          editable={!locked}
        />
      </View>
      {errors.name && <Message tone="error">{errors.name}</Message>}
      {twin && (
        <Message tone="muted">
          {own ? t.form.youHave(values.name.trim()) : t.form.theyHave(ownerName, values.name.trim())}
        </Message>
      )}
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
          label={t.form.decrease}
          onPress={() => !locked && set({ doseText: stepDose(values.doseText, -1, values.shape) })}
        />
        <View style={styles.fill}>
          <LabeledField
            label={t.form.dose}
            value={values.doseText}
            onChangeText={(doseText) => set({ doseText })}
            placeholder={t.form.dosePlaceholder}
            maxLength={100}
            editable={!locked}
          />
        </View>
        <IconButton
          icon="add"
          label={t.form.increase}
          onPress={() => !locked && set({ doseText: stepDose(values.doseText, 1, values.shape) })}
        />
      </View>
      {errors.doseText && <Message tone="error">{errors.doseText}</Message>}
    </>
  );

  const when = (
    <>
      <Overline>{t.form.howOften}</Overline>
      <ChipRow>
        {REPEAT_KINDS.map((kind) => (
          <Chip
            key={kind}
            label={t.form.repeat[kind]}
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
            label={t.form.fewerDays}
            onPress={() =>
              !locked && set({ repeatEvery: Math.max(MIN_EVERY, values.repeatEvery - 1) })
            }
          />
          <Message style={[styles.fill, styles.centre, typography.doseName]}>
            {t.form.every(values.repeatEvery)}
          </Message>
          <IconButton
            icon="add"
            label={t.form.moreDays}
            onPress={() =>
              !locked && set({ repeatEvery: Math.min(MAX_EVERY, values.repeatEvery + 1) })
            }
          />
        </View>
      )}
      {counted && (
        <>
          <DateField
            label={t.form.firstDay}
            value={values.startDate}
            onChange={(startDate) => set({ startDate })}
            disabled={locked}
          />
          {values.repeatKind === 'monthly' && (
            <Message tone="muted">
              {t.form.onDay(Number(values.startDate.slice(8)))}
            </Message>
          )}
        </>
      )}
      {values.repeatKind === 'as_needed' ? (
        <Message tone="muted">
          {t.form.asNeededNote}
        </Message>
      ) : (
        <ScheduleEditor
        weekdays={values.repeatKind === 'weekly'}
        times={values.times}
        onChange={(times) => set({ times })}
        errors={errors.times}
        timeZoneNote={owner && t.form.timesZone(owner.name, owner.timezone)}
        disabled={locked}
      />
      )}
      <Overline>{t.form.food}</Overline>
      <ChipRow>
        {FOODS.map((food) => (
          <Chip
            key={food}
            label={t.form.foods[food]}
            accessibilityLabel={t.form.foodLabels[food]}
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
        <Message tone="muted">{t.form.forMember(ownerName)}</Message>
        <Message tone="muted">
          {describeSchedules(
            values.times.flatMap((row) =>
              row.time ? [{ time: row.time, days: row.everyDay ? [] : row.days }] : [],
            ),
            undefined,
            values,
          )}
        </Message>
        {values.food && <Message tone="muted">{t.form.foodLabels[values.food]}</Message>}
      </View>
    </Card>
  );

  const rest = (
    <>
      {/* Counted repeats ask for it with the times, as the days follow from it. */}
      {!counted && (
        <DateField
          label={t.form.starts}
          value={values.startDate}
          onChange={(startDate) => set({ startDate })}
          disabled={locked}
        />
      )}
      <DateField
        label={t.form.ends}
        value={values.endDate}
        onChange={(endDate) => set({ endDate })}
        onClear={() => set({ endDate: null })}
        earliest={values.startDate}
        error={errors.endDate}
        disabled={locked}
      />
      <LabeledField
        label={t.form.notes}
        value={values.notes}
        onChangeText={(notes) => set({ notes })}
        maxLength={500}
        multiline
        editable={!locked}
      />
      <Overline>{t.form.stock}</Overline>
      <LabeledField
        label={t.form.quantity}
        value={values.quantity}
        onChangeText={(quantity) => set({ quantity })}
        keyboardType="decimal-pad"
        placeholder={t.form.quantityPlaceholder}
        help={t.form.quantityHelp}
        error={errors.quantity}
        maxLength={8}
        editable={!locked}
      />
      <DateField
        label={t.form.expiry}
        value={values.expiryDate}
        onChange={(expiryDate) => set({ expiryDate })}
        onClear={() => set({ expiryDate: null })}
        disabled={locked}
      />
      <Message tone="muted">{seenBy}</Message>
      {savedNote && <Message tone="error">{savedNote}</Message>}
      {failure && <Message tone="error">{failure}</Message>}
    </>
  );

  const last = !adding || step === t.form.steps.length - 1;
  const whose = owner && owner.userId !== profile?.id ? owner.name : undefined;
  const header = !adding
    ? { title, accent: t.form.editAccent }
    : step === 1
      ? {
          title: whose ? t.form.whenTitleFor(whose) : t.form.whenTitle,
          accent: t.form.whenAccent,
        }
      : t.form.steps[step];

  return (
    <ModalFrame
      title={header.title}
      accent={header.accent}
      subtitle={adding ? t.form.step(step + 1, t.form.steps.length) : undefined}
      onClose={close}
      top={
        adding ? (
          <View style={[styles.stepper, { gap: spacing.sm }]} importantForAccessibility="no-hide-descendants">
            {t.form.steps.map((each, index) => (
              <View
                key={each.title}
                style={[styles.bar, { backgroundColor: colors.primary, opacity: index <= step ? 1 : 0.25 }]}
              />
            ))}
          </View>
        ) : undefined
      }
      footer={
        savedNote ? (
          <Button label={t.common.done} onPress={close} />
        ) : last ? (
          <>
            <Button
              label={busy === 'save' ? t.form.savingMedicine : failure ? t.common.tryAgain : t.form.saveMedicine}
              busy={busy === 'save'}
              disabled={busy === 'stop' || photoBusy}
              onPress={save}
            />
            {adding && (
              <Button label={t.common.back} variant="link" compact disabled={locked} onPress={() => setStep(1)} />
            )}
          </>
        ) : (
          <>
            <Button label={t.common.continue} onPress={next} />
            {step > 0 && <Button label={t.common.back} variant="link" compact onPress={() => setStep(step - 1)} />}
          </>
        )
      }>
      {medicine && (
        <Card>
          <Message>{t.form.forMember(ownerName)}</Message>
          <Message tone="muted">{t.medicines.addedBy(adderName(medicine.addedBy, members))}</Message>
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
              title={t.form.stopTitle(medicine.name)}
              accent={t.form.stopAccent(medicine.name)}
              message={t.form.stopMessage(medicine.name)}
              cancelLabel={t.form.keep}
              confirmLabel={t.form.stop}
              busyLabel={t.form.stopping}
              busy={busy === 'stop'}
              error={stopFailed ? t.form.stopFailed : undefined}
              onCancel={() => {
                setConfirmingStop(false);
                setStopFailed(false);
              }}
              onConfirm={() => stop(medicine.id)}
            />
          )}
          {!confirmingStop && (
            <Button
              label={t.form.stop}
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
  bar: { flex: 1, height: 5, borderRadius: 3 },
  centre: { textAlign: 'center' },
});
