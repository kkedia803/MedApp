export type AuthStatus = 'loading' | 'error' | 'signed-out' | 'needs-profile' | 'ready';

export type SessionState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'loaded'; userId: string | null };

export type ProfileLookup = { userId: string; kind: 'found' | 'missing' | 'error' };

/** Decides which screens are reachable. `profile` is null until a lookup finishes. */
export function resolveAuthStatus(
  session: SessionState,
  profile: ProfileLookup | null,
): AuthStatus {
  if (session.kind !== 'loaded') return session.kind;
  if (!session.userId) return 'signed-out';
  // A result for a previous account says nothing about this one.
  if (!profile || profile.userId !== session.userId) return 'loading';
  if (profile.kind === 'error') return 'error';
  return profile.kind === 'found' ? 'ready' : 'needs-profile';
}
