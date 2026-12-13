import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LabeledField } from '@/components/labeled-field';
import { Message } from '@/components/message';
import { ModalFrame } from '@/components/modal-frame';
import { Orb } from '@/components/orb';

import { useTheme } from '@/theme/use-theme';

import { closeModal } from './close-modal';
import { type InvitePreview, type InviteProblem, joinGroup, previewInvite } from './groups-api';
import { useGroups } from './groups-provider';
import { extractCode } from './invite-link';

const PROBLEMS: Record<InviteProblem, string> = {
  invalid: 'Check the code and try again.',
  expired: 'This invite has expired. Ask for a new invite.',
  used_up: 'This invite has been used up. Ask for a new invite.',
  rate_limited: 'Too many attempts. Try again later.',
};

type Found = Extract<InvitePreview, { groupName: string }>;

/** `initialCode` comes from an invite link and is checked straight away. */
export function JoinGroupScreen({ initialCode }: { initialCode: string }) {
  const { select, reload } = useGroups();
  const { typography } = useTheme();
  const [code, setCode] = useState(initialCode);
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState<'checking' | 'joining' | null>(initialCode ? 'checking' : null);
  const [problem, setProblem] = useState<string>();
  /** A network failure, as opposed to an answer about the code. */
  const [failed, setFailed] = useState(false);

  const lookUp = useCallback(
    (inviteCode: string) =>
      previewInvite(inviteCode).then(
        (preview) => {
          if (preview.status === 'valid' || preview.status === 'member') setFound(preview);
          else setProblem(PROBLEMS[preview.status]);
          setBusy(null);
        },
        () => {
          setProblem("Couldn't check the invite.");
          setFailed(true);
          setBusy(null);
        },
      ),
    [],
  );

  useEffect(() => {
    if (initialCode) lookUp(extractCode(initialCode));
  }, [initialCode, lookUp]);

  function check() {
    setFound(null);
    setFailed(false);
    const inviteCode = extractCode(code);
    if (!inviteCode) {
      setProblem('Enter the code from your invite.');
      return;
    }
    setProblem(undefined);
    setBusy('checking');
    lookUp(inviteCode);
  }

  /** Also opens the group of an existing member, without using up the invite. */
  async function join() {
    setBusy('joining');
    setProblem(undefined);
    setFailed(false);
    try {
      const result = await joinGroup(extractCode(code));
      if (result.status === 'joined' || result.status === 'member') {
        select(result.groupId);
        await reload();
        router.dismissTo(result.status === 'joined' ? '/today' : '/group');
        return;
      }
      setFound(null);
      setProblem(PROBLEMS[result.status]);
    } catch {
      setProblem("Couldn't join the group.");
      setFailed(true);
    }
    setBusy(null);
  }

  return (
    <ModalFrame title="Join group" accent="group" onClose={closeModal}>
      <Orb icon="key" />
      <LabeledField
        label="Invite code"
        value={code}
        onChangeText={(text) => {
          setCode(text);
          setFound(null);
          setProblem(undefined);
          setFailed(false);
        }}
        help={code ? undefined : 'Enter the code from your invite.'}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />
      {problem && <Message tone="error">{problem}</Message>}
      {busy === 'checking' && <Message>Checking invite…</Message>}

      {found ? (
        <>
          <Card>
            <Message style={typography.section}>{found.groupName}</Message>
            {found.status === 'member' ? (
              <Message>{"You're already in this group."}</Message>
            ) : (
              <Message>{"Group members can see each other's medicines."}</Message>
            )}
          </Card>
          <Button
            label={
              busy === 'joining'
                ? 'Joining group…'
                : failed
                  ? 'Try again'
                  : found.status === 'member'
                    ? 'Open group'
                    : `Join ${found.groupName}`
            }
            busy={busy === 'joining'}
            onPress={join}
          />
        </>
      ) : (
        <Button
          label={failed ? 'Try again' : 'Check code'}
          busy={busy === 'checking'}
          onPress={check}
        />
      )}
    </ModalFrame>
  );
}
