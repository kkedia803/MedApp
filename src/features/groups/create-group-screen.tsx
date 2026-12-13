import { router, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@/components/button';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Orb } from '@/components/orb';

import { closeModal } from './close-modal';
import { createGroup } from './groups-api';
import { useGroups } from './groups-provider';

export function CreateGroupScreen() {
  const { select, reload } = useGroups();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [created, setCreated] = useState(false);

  usePreventRemove(name.trim() !== '' && !created, ({ repeat }) => {
    Alert.alert('Discard your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: repeat },
    ]);
  });

  // After the render that lifts the discard guard above.
  useEffect(() => {
    if (created) router.dismissTo('/today');
  }, [created]);

  async function submit() {
    setFailed(false);
    if (!name.trim()) {
      setNameError('Enter a group name.');
      return;
    }
    setBusy(true);
    try {
      const group = await createGroup(name.trim());
      select(group.id);
      await reload();
      setCreated(true);
    } catch {
      setFailed(true);
      setBusy(false);
      // The group may exist if only the reply was lost.
      reload();
    }
  }

  return (
    <ModalFrame
      title="Create group"
      accent="group"
      subtitle="Everyone in it can see each other's medicines."
      onClose={closeModal}>
      <Orb icon="group_add" />
      <LabeledField
        label="Group name"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setNameError(undefined);
        }}
        error={nameError}
        maxLength={60}
        editable={!busy}
      />
      {failed && <Message tone="error">{"Couldn't create the group."}</Message>}
      <Button
        label={busy ? 'Creating group…' : failed ? 'Try again' : 'Create group'}
        busy={busy}
        onPress={submit}
      />
    </ModalFrame>
  );
}
