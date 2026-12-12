import { supabase } from '@/lib/supabase';

import { currentUser, fetchDoseState, recordTaken } from '../dose-api';

jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(), from: jest.fn(), auth: { getSession: jest.fn() } },
}));

const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const getSession = jest.mocked(supabase.auth.getSession) as unknown as jest.Mock;
const answer = (error: object | null) => rpc.mockReturnValue({ abortSignal: async () => ({ error }) });

it('records through set_dose_status with the revision', async () => {
  answer(null);

  expect(await recordTaken('one', 3)).toBe('recorded');
  expect(rpc).toHaveBeenCalledWith('set_dose_status', {
    p_dose_id: 'one',
    p_status: 'taken',
    p_revision: 3,
  });
});

it.each([
  ['PT409', 'changed'],
  ['PT404', 'gone'],
  ['PT422', 'too-early'],
  ['', 'retry'],
  ['PGRST301', 'retry'],
  ['57P01', 'retry'],
])('treats the error %p as %s', async (code, result) => {
  answer({ code });

  expect(await recordTaken('one', 0)).toBe(result);
});

it('retries when the call itself fails', async () => {
  rpc.mockImplementation(() => {
    throw new TypeError('Network request failed');
  });

  expect(await recordTaken('one', 0)).toBe('retry');
});

it('tells signed out apart from not being able to tell', async () => {
  getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
  expect(await currentUser()).toEqual({ kind: 'signed-out' });

  getSession.mockResolvedValueOnce({ data: { session: null }, error: new Error('offline') });
  expect(await currentUser()).toEqual({ kind: 'unknown' });

  getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'rin' } } }, error: null });
  expect(await currentUser()).toEqual({ kind: 'user', id: 'rin' });
});

it.each([
  [{ data: { status: 'pending' }, error: null }, 'pending'],
  [{ data: { status: 'missed' }, error: null }, 'pending'],
  [{ data: { status: 'skipped' }, error: null }, 'recorded'],
  [{ data: null, error: null }, 'gone'],
  [{ data: null, error: { code: '' } }, 'unknown'],
])('reads the state of a dose from %p', async (reply, state) => {
  const builder = {
    select: () => builder,
    eq: () => builder,
    abortSignal: () => builder,
    maybeSingle: async () => reply,
  };
  (jest.mocked(supabase.from) as unknown as jest.Mock).mockReturnValue(builder);

  expect(await fetchDoseState('one')).toBe(state);
});
