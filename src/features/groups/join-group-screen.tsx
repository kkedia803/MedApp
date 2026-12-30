import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { strings, useStrings } from '@/i18n';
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

const problemText = (problem: InviteProblem) => strings().join.problems[problem];

type Found = Extract<InvitePreview, { groupName: string }>;

/** `initialCode` comes from an invite link and is checked straight away. */
export function JoinGroupScreen({ initialCode }: { initialCode: string }) {
  const t = useStrings();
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
          else setProblem(problemText(preview.status));
          setBusy(null);
        },
        () => {
          setProblem(strings().join.checkFailed);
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
      setProblem(t.join.help);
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
        // Someone new is asked what the group may see and who may edit.
        if (result.status === 'joined') {
          router.replace({ pathname: '/group/welcome', params: { groupId: result.groupId } });
        } else {
          router.dismissTo('/group');
        }
        return;
      }
      setFound(null);
      setProblem(problemText(result.status));
    } catch {
      setProblem(t.join.failed);
      setFailed(true);
    }
    setBusy(null);
  }

  return (
    <ModalFrame title={t.join.title} accent={t.join.titleAccent} onClose={closeModal}>
      <Orb icon="key" />
      <LabeledField
        label={t.join.code}
        value={code}
        onChangeText={(text) => {
          setCode(text);
          setFound(null);
          setProblem(undefined);
          setFailed(false);
        }}
        help={code ? undefined : t.join.help}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />
      {problem && <Message tone="error">{problem}</Message>}
      {busy === 'checking' && <Message>{t.join.checking}</Message>}

      {found ? (
        <>
          <Card>
            <Message style={typography.section}>{found.groupName}</Message>
            {found.status === 'member' ? (
              <Message>{t.join.alreadyIn}</Message>
            ) : (
              <Message>{t.join.seeEach}</Message>
            )}
          </Card>
          <Button
            label={
              busy === 'joining'
                ? t.join.joining
                : failed
                  ? t.common.tryAgain
                  : found.status === 'member'
                    ? t.join.open
                    : t.join.joinNamed(found.groupName)
            }
            busy={busy === 'joining'}
            onPress={join}
          />
        </>
      ) : (
        <Button
          label={failed ? t.common.tryAgain : t.join.check}
          busy={busy === 'checking'}
          onPress={check}
        />
      )}
    </ModalFrame>
  );
}
