import { useState } from 'react';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Title } from '@/components/title';
import { useAuth } from '@/features/auth/auth-provider';

import { ProfileForm } from './profile-form';
import { getDeviceTimeZone } from './time-zones';

export function ProfileSetupScreen() {
  const t = useStrings();
  const { saveProfile, signOut } = useAuth();
  const [timezone] = useState(getDeviceTimeZone);
  const [signOutFailed, setSignOutFailed] = useState(false);

  return (
    <Screen>
      <Title accent={t.profile.titleAccent}>{t.profile.title}</Title>
      <Message tone="muted">{t.profile.intro}</Message>
      <ProfileForm
        initialValues={{ displayName: '', timezone, phone: '' }}
        onSubmit={saveProfile}
      />
      {/* For someone who picked the wrong Google account. */}
      {signOutFailed && <Message tone="error">{t.common.signOutFailed}</Message>}
      <Button
        label={t.common.signOut}
        variant="link"
        compact
        onPress={() => signOut().catch(() => setSignOutFailed(true))}
      />
    </Screen>
  );
}
