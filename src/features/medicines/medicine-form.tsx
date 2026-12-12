import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { Button } from '@/components/button';
import { ConfirmAction } from '@/components/confirm-action';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { SelectField } from '@/components/select-field';
import { useDiscardGuard } from '@/components/use-discard-guard';
import { closeModal } from '@/features/groups/close-modal';
import type { Group, Member } from '@/features/groups/groups-api';
import { requestReminderSync } from '@/features/reminders/events';

import { todayIn } from './date-time';
import { DateField } from './date-field';
import { adderName } from './medicine-list';
import { type MedicineErrors, type MedicineValues, validateMedicine } from './medicine-values';
import {
  addMedicine,
  type Medicine,
  newMedicineId,
  stopMedicine,
  updateMedicine,
} from './medicines-api';
import { ScheduleEditor } from './schedule-editor';

type Props = {
  title: string;
  group: Group;
  members: Member[];
  initial: MedicineValues;
  /** Left out when adding. */
  medicine?: Medicine;
};

const close = () => closeModal('/medicines');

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
  const owner = members.find((member) => member.userId === values.forUserId);
  const ownerName = owner?.name ?? 'This member';

  useDiscardGuard(!done && JSON.stringify(values) !== JSON.stringify(initial));

  // After the render that lifts the discard guard above.
  useEffect(() => {
    if (done) close();
  }, [done]);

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
    try {
      if (medicine) await updateMedicine(medicine.id, result.input);
      else await addMedicine(newId, group.id, values.forUserId, result.input);
      requestReminderSync();
      AccessibilityInfo.announceForAccessibility('Medicine saved');
      setDone(true);
    } catch (error) {
      setFailure(saveProblem(error, !medicine, ownerName));
      setBusy(null);
    }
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

  const locked = busy !== null;

  return (
    <ModalFrame title={title} onClose={close}>
      {medicine ? (
        <Message>{`For ${ownerName}`}</Message>
      ) : (
        <SelectField
          label="For"
          value={values.forUserId}
          options={members.map((member) => ({ value: member.userId, label: member.name }))}
          onChange={chooseOwner}
          disabled={locked}
        />
      )}
      <LabeledField
        label="Medicine name"
        value={values.name}
        onChangeText={(name) => set({ name })}
        error={errors.name}
        maxLength={100}
        editable={!locked}
      />
      <LabeledField
        label="Dose"
        value={values.doseText}
        onChangeText={(doseText) => set({ doseText })}
        error={errors.doseText}
        placeholder="For example 1 tablet"
        maxLength={100}
        editable={!locked}
      />
      <ScheduleEditor
        times={values.times}
        onChange={(times) => set({ times })}
        errors={errors.times}
        timeZoneNote={
          owner && `Times are in ${owner.name}'s time zone, ${owner.timezone}.`
        }
        disabled={locked}
      />
      <DateField
        label="Starts"
        value={values.startDate}
        onChange={(startDate) => set({ startDate })}
        disabled={locked}
      />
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
      <Message tone="muted">{`Everyone in ${group.name} can see this medicine.`}</Message>
      {failure && <Message tone="error">{failure}</Message>}
      <Button
        label={busy === 'save' ? 'Saving medicine…' : failure ? 'Try again' : 'Save medicine'}
        busy={busy === 'save'}
        disabled={busy === 'stop'}
        onPress={save}
      />

      {medicine && (
        <>
          <Message tone="muted">{`Added by ${adderName(medicine.addedBy, members)}`}</Message>
          {confirmingStop ? (
            <ConfirmAction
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
          ) : (
            <Button
              label="Stop medicine"
              variant="secondary"
              disabled={locked}
              onPress={() => setConfirmingStop(true)}
            />
          )}
        </>
      )}
    </ModalFrame>
  );
}
