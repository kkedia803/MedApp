import type { ProfileInput } from './profile-api';

export type ProfileFormValues = { displayName: string; timezone: string; phone: string };
export type ProfileErrors = Partial<Record<keyof ProfileFormValues, string>>;

// Both limits mirror the checks on public.profiles.
const NAME_MAX = 60;
const PHONE = /^\+[1-9][0-9]{6,14}$/;

export function validateProfile(
  values: ProfileFormValues,
): { profile: ProfileInput; errors?: never } | { profile?: never; errors: ProfileErrors } {
  const errors: ProfileErrors = {};

  const name = values.displayName.trim();
  if (!name) errors.displayName = 'Enter the name your group will see.';
  // Spread counts characters as the database does (an emoji is one, not two).
  else if ([...name].length > NAME_MAX) errors.displayName = `Use ${NAME_MAX} characters or fewer.`;

  if (!values.timezone) errors.timezone = 'Choose your time zone.';

  // People type spaces, dashes and brackets; wa.me links need digits only.
  const phone = values.phone.replace(/[\s\-().]/g, '');
  if (phone && !PHONE.test(phone)) {
    errors.phone = 'Start with + and your country code, for example +1 202 555 0123.';
  }

  if (Object.keys(errors).length > 0) return { errors };
  return { profile: { display_name: name, timezone: values.timezone, phone: phone || null } };
}
