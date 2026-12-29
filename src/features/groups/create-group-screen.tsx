import { router, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Orb } from '@/components/orb';

import { closeModal } from './close-modal';
import { createGroup } from './groups-api';
import { useGroups } from './groups-provider';

export function CreateGroupScreen() {
  const t = useStrings();
  const { select, reload } = useGroups();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The id of the group just made. */
  const [created, setCreated] = useState<string>();

  usePreventRemove(name.trim() !== '' && !created, ({ repeat }) => {
    Alert.alert(t.common.discardTitle, undefined, [
      { text: t.common.keepEditing, style: 'cancel' },
      { text: t.common.discard, style: 'destructive', onPress: repeat },
    ]);
  });

  // After the render that lifts the discard guard above.
  useEffect(() => {
    if (created) router.replace({ pathname: '/group/welcome', params: { groupId: created } });
  }, [created]);

  async function submit() {
    setFailed(false);
    if (!name.trim()) {
      setNameError(t.group.enterName);
      return;
    }
    setBusy(true);
    try {
      const group = await createGroup(name.trim());
      select(group.id);
      await reload();
      setCreated(group.id);
    } catch {
      setFailed(true);
      setBusy(false);
      // The group may exist if only the reply was lost.
      reload();
    }
  }

  return (
    <ModalFrame
      title={t.group.createTitle}
      accent={t.group.createAccent}
      subtitle={t.group.createSubtitle}
      onClose={closeModal}>
      <Orb icon="group_add" />
      <LabeledField
        label={t.group.name}
        value={name}
        onChangeText={(text) => {
          setName(text);
          setNameError(undefined);
        }}
        error={nameError}
        maxLength={60}
        editable={!busy}
      />
      {failed && <Message tone="error">{t.group.createFailed}</Message>}
      <Button
        label={busy ? t.group.creating : failed ? t.common.tryAgain : t.group.create}
        busy={busy}
        onPress={submit}
      />
    </ModalFrame>
  );
}
