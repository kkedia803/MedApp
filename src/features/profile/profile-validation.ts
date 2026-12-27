import type { ProfileInput } from './profile-api';
import { strings } from '@/i18n';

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
  const words = strings().profile;
  if (!name) errors.displayName = words.enterName;
  // Spread counts characters as the database does (an emoji is one, not two).
  else if ([...name].length > NAME_MAX) errors.displayName = words.nameTooLong(NAME_MAX);

  if (!values.timezone) errors.timezone = words.chooseZone;

  // People type spaces, dashes and brackets; wa.me links need digits only.
  const phone = values.phone.replace(/[\s\-().]/g, '');
  if (phone && !PHONE.test(phone)) {
    errors.phone = words.badPhone;
  }

  if (Object.keys(errors).length > 0) return { errors };
  return { profile: { display_name: name, timezone: values.timezone, phone: phone || null } };
}
