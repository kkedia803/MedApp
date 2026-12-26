import { useEffect, useState } from 'react';

import { useStrings } from '@/i18n';
import { Avatar } from '@/components/avatar';
import { ModalFrame } from '@/components/modal-frame';
import { useDiscardGuard } from '@/components/use-discard-guard';
import { useAuth } from '@/features/auth/auth-provider';
import { closeModal } from '@/features/groups/close-modal';

import type { ProfileInput } from './profile-api';
import { ProfileForm } from './profile-form';

const close = () => closeModal('/settings');

/** The first-run profile form again, filled in. */
export function EditProfileScreen() {
  const t = useStrings();
  const { profile, saveProfile } = useAuth();
  // Fixed when the screen opens, so a save does not look like an unsaved change.
  const [initial] = useState(() => ({
    displayName: profile?.display_name ?? '',
    timezone: profile?.timezone ?? '',
    phone: profile?.phone ?? '',
  }));
  const [dirty, setDirty] = useState(false);
  const [done, setDone] = useState(false);

  useDiscardGuard(dirty && !done);

  // After the render that lifts the discard guard above.
  useEffect(() => {
    if (done) close();
  }, [done]);

  async function save(input: ProfileInput) {
    await saveProfile(input);
    setDone(true);
  }

  return (
    <ModalFrame
      title={t.profile.editTitle}
      accent={t.profile.editAccent}
      portrait={profile && <Avatar id={profile.id} name={profile.display_name} size={96} />}
      onClose={close}>
      <ProfileForm initialValues={initial} onSubmit={save} onDirtyChange={setDirty} />
    </ModalFrame>
  );
}
