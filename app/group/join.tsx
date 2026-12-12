import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import { JoinGroupScreen } from '@/features/groups/join-group-screen';
import { usePendingInvite } from '@/features/groups/pending-invite';

/** Open to every visitor, so an invite link's code is never lost. */
export default function JoinGroup() {
  const { status } = useAuth();
  const { code = '' } = useLocalSearchParams<{ code?: string }>();

  if (status !== 'ready') {
    return <HoldInvite code={code} href={status === 'signed-out' ? '/sign-in' : '/profile'} />;
  }
  return <JoinGroupScreen key={code} initialCode={code} />;
}

function HoldInvite({ code, href }: { code: string; href: '/sign-in' | '/profile' }) {
  const { remember } = usePendingInvite();
  const navigation = useNavigation();

  useEffect(() => {
    if (code) remember(code);
  }, [code, remember]);

  useFocusEffect(
    useCallback(() => {
      // Going back keeps what was typed on the screen the link arrived over.
      // The tabs beneath are only the link's anchor, and closed to this visitor.
      const state = navigation.getState();
      const beneath = state?.routes[(state.index ?? 0) - 1]?.name;
      if (beneath && beneath !== '(tabs)') router.back();
      else router.replace(href);
    }, [href, navigation]),
  );

  return null;
}
