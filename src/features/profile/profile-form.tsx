import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';

import type { ProfileInput } from './profile-api';
import { type ProfileErrors, type ProfileFormValues, validateProfile } from './profile-validation';
import { TimeZonePicker } from './time-zone-picker';

type Props = {
  initialValues: ProfileFormValues;
  onSubmit: (profile: ProfileInput) => Promise<void>;
  /** Told whether anything differs from `initialValues` as they were first given. */
  onDirtyChange?: (dirty: boolean) => void;
};

export function ProfileForm({ initialValues, onSubmit, onDirtyChange }: Props) {
  const [initial] = useState(initialValues);
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const dirty =
    values.displayName !== initial.displayName ||
    values.timezone !== initial.timezone ||
    values.phone !== initial.phone;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  function set(field: keyof ProfileFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit() {
    const result = validateProfile(values);
    setErrors(result.errors ?? {});
    setFailed(false);
    if (!result.profile) return;

    setSaving(true);
    try {
      await onSubmit(result.profile);
    } catch (error) {
      // 22023: the database does not know this time zone.
      if ((error as { code?: string }).code === '22023') {
        setErrors({ timezone: 'Choose another time zone.' });
      } else {
        setFailed(true);
      }
    }
    setSaving(false);
  }

  return (
    <>
      <LabeledField
        label="Name"
        value={values.displayName}
        onChangeText={(text) => set('displayName', text)}
        error={errors.displayName}
        autoComplete="name"
        editable={!saving}
      />
      <TimeZonePicker
        value={values.timezone}
        onChange={(zone) => set('timezone', zone)}
        error={errors.timezone}
        disabled={saving}
      />
      <LabeledField
        label="Phone (optional)"
        value={values.phone}
        onChangeText={(text) => set('phone', text)}
        error={errors.phone}
        help="Your group can use this number to nudge you on WhatsApp."
        placeholder="+country code and number"
        keyboardType="phone-pad"
        autoComplete="tel"
        editable={!saving}
      />
      {failed && <Message tone="error">{"Couldn't save your profile."}</Message>}
      <Button
        label={saving ? 'Saving profile…' : failed ? 'Try again' : 'Save profile'}
        busy={saving}
        onPress={submit}
      />
    </>
  );
}
