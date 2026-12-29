import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import { useLoad } from '@/features/medicines/use-load';

import { loadCircle } from './circle';

/** The signed-in user as a viewer; undefined for a moment while signing out. */
export function useViewer() {
  const { profile } = useAuth();
  return profile
    ? { id: profile.id, name: profile.display_name, timezone: profile.timezone }
    : undefined;
}

/** Everyone you share a group with, reloaded whenever the screen comes to the front. */
export function useCircle() {
  const viewer = useViewer();
  const { id = '', name = '', timezone = 'UTC' } = viewer ?? {};
  const load = useCallback(() => loadCircle({ id, name, timezone }), [id, name, timezone]);
  const result = useLoad(load);
  const { reload } = result;

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return result;
}
