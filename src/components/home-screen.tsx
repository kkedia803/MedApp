import { useState } from 'react';

import { useAuth } from '@/features/auth/auth-provider';

import { Button } from './button';
import { Message } from './message';
import { Screen } from './screen';
import { Title } from './title';

/** Placeholder home until the tabs arrive with groups and medicines. */
export function HomeScreen() {
  const { profile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onSignOut() {
    setBusy(true);
    setFailed(false);
    try {
      await signOut();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Screen centered>
      <Title>MedApp</Title>
      <Message tone="muted">Family medicine tracker</Message>
      {profile && <Message>{`Signed in as ${profile.display_name}`}</Message>}
      {failed && <Message tone="error">{"Couldn't sign out. Try again."}</Message>}
      <Button
        label={busy ? 'Signing out…' : 'Sign out'}
        variant="secondary"
        busy={busy}
        onPress={onSignOut}
      />
    </Screen>
  );
}
