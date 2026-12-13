import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchProfile, type Profile, type ProfileInput, saveProfile } from '@/features/profile/profile-api';
import { removePushToken } from '@/features/push/push-token';
import { supabase } from '@/lib/supabase';

import { clearDeletionMarker, settleDeletion } from './deletion-marker';
import { signOut } from './google-sign-in';
import { type AuthStatus, type ProfileLookup, resolveAuthStatus, type SessionState } from './route-guard';

type Auth = {
  status: AuthStatus;
  /** The signed-in user's profile; null until there is one. */
  profile: Profile | null;
  /** Creates or updates the signed-in user's profile. */
  saveProfile: (input: ProfileInput) => Promise<void>;
  /** Reloads the session and profile after `status` is `error`. */
  retry: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider');
  return auth;
}

type Lookup = ProfileLookup & { profile: Profile | null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ kind: 'loading' });
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [attempt, setAttempt] = useState(0);
  const userId = session.kind === 'loaded' ? session.userId : null;

  useEffect(() => {
    let active = true;
    // No Supabase calls inside this callback: the client holds a lock while it runs.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // getSession() below does the first load, because it also reports errors.
      if (event === 'INITIAL_SESSION') return;
      if (!next) setLookup(null);
      setSession({ kind: 'loaded', userId: next?.user.id ?? null });
    });
    const firstLoad = (next: SessionState) => {
      // An auth event that arrived meanwhile is newer than this result.
      if (active) setSession((current) => (current.kind === 'loaded' ? current : next));
    };
    supabase.auth.getSession().then(
      ({ data: { session: stored }, error }) =>
        firstLoad(error ? { kind: 'error' } : { kind: 'loaded', userId: stored?.user.id ?? null }),
      () => firstLoad({ kind: 'error' }),
    );
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [attempt]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    fetchProfile(userId).then(
      (profile) => {
        // The account exists, so an earlier attempt to delete it did not happen.
        if (profile) clearDeletionMarker(userId).catch(() => {});
        if (active) setLookup({ userId, profile, kind: profile ? 'found' : 'missing' });
      },
      () => {
        if (active) setLookup({ userId, profile: null, kind: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  // Supabase refreshes tokens on a timer, which should only run while the app is in front.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => subscription.remove();
  }, []);

  const auth: Auth = {
    status: resolveAuthStatus(session, lookup),
    profile: lookup && lookup.userId === userId ? lookup.profile : null,
    async saveProfile(input) {
      if (!userId) throw new Error('Not signed in');
      const profile = await saveProfile(userId, input);
      setLookup({ userId, profile, kind: 'found' });
    },
    retry() {
      setLookup(null);
      setSession({ kind: 'loading' });
      setAttempt((count) => count + 1);
    },
    async signOut() {
      // Both need the session, which signing out ends.
      if (userId) {
        await settleDeletion(userId, async () => (await fetchProfile(userId)) !== null);
      }
      await removePushToken();
      await signOut();
    },
  };

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}
