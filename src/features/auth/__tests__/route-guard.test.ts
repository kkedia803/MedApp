import { resolveAuthStatus, type ProfileLookup, type SessionState } from '../route-guard';

const signedIn: SessionState = { kind: 'loaded', userId: 'user-a' };
const lookup = (kind: ProfileLookup['kind'], userId = 'user-a'): ProfileLookup => ({ userId, kind });

describe('resolveAuthStatus', () => {
  it.each<[string, SessionState, ProfileLookup | null, string]>([
    ['the session is being read', { kind: 'loading' }, null, 'loading'],
    ['the session cannot be read', { kind: 'error' }, null, 'error'],
    ['there is no session', { kind: 'loaded', userId: null }, null, 'signed-out'],
    ['signed out with an old result', { kind: 'loaded', userId: null }, lookup('found'), 'signed-out'],
    ['the profile is being read', signedIn, null, 'loading'],
    ['the result is for another account', signedIn, lookup('found', 'user-b'), 'loading'],
    ['the profile cannot be read', signedIn, lookup('error'), 'error'],
    ['there is no profile yet', signedIn, lookup('missing'), 'needs-profile'],
    ['there is a profile', signedIn, lookup('found'), 'ready'],
  ])('when %s', (_name, session, profile, expected) => {
    expect(resolveAuthStatus(session, profile)).toBe(expected);
  });
});
