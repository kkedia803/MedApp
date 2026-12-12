import { useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';

import { ProfileForm } from './profile-form';
import { getDeviceTimeZone } from './time-zones';

export function ProfileSetupScreen() {
  const { saveProfile, signOut } = useAuth();
  const [timezone] = useState(getDeviceTimeZone);
  const [signOutFailed, setSignOutFailed] = useState(false);

  return (
    <Screen>
      <Title>Your profile</Title>
      <ProfileForm
        initialValues={{ displayName: '', timezone, phone: '' }}
        onSubmit={saveProfile}
      />
      {/* For someone who picked the wrong Google account. */}
      {signOutFailed && <Message tone="error">{"Couldn't sign out. Try again."}</Message>}
      <Button
        label="Sign out"
        variant="secondary"
        onPress={() => signOut().catch(() => setSignOutFailed(true))}
      />
    </Screen>
  );
}
