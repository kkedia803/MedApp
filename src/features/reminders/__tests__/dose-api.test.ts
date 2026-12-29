import { supabase } from '@/lib/supabase';

import { currentUser, fetchDoseState, setDoseStatus } from '../dose-api';

jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(), from: jest.fn(), auth: { getSession: jest.fn() } },
}));

const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const getSession = jest.mocked(supabase.auth.getSession) as unknown as jest.Mock;
const answer = (error: object | null, data: object | null = null) =>
  rpc.mockReturnValue({ abortSignal: async () => ({ data, error }) });

it('records through set_dose_status with the revision, and returns the record', async () => {
  answer(null, {
    status: 'skipped',
    acted_by: 'rin',
    acted_at: '2030-01-01T08:00:00+00:00',
    revision: 4,
  });

  expect(await setDoseStatus('one', 'skipped', 3)).toEqual({
    result: 'recorded',
    record: {
      status: 'skipped',
      actedBy: 'rin',
      actedAt: Date.UTC(2030, 0, 1, 8),
      revision: 4,
    },
  });
  expect(rpc).toHaveBeenCalledWith('set_dose_status', {
    p_dose_id: 'one',
    p_status: 'skipped',
    p_revision: 3,
  });
});

it('sends when a late mark was made', async () => {
  answer({ code: '' });

  await setDoseStatus('one', 'taken', 3, Date.UTC(2030, 0, 1, 8));

  expect(rpc).toHaveBeenLastCalledWith('set_dose_status', {
    p_dose_id: 'one',
    p_status: 'taken',
    p_revision: 3,
    p_acted_at: '2030-01-01T08:00:00.000Z',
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

  expect(await setDoseStatus('one', 'taken', 0)).toEqual({ result });
});

it('tells a view-only refusal apart, though it arrives as PT409', async () => {
  answer({ code: 'PT409', details: 'view-only' });

  expect(await setDoseStatus('one', 'taken', 0)).toEqual({ result: 'view-only' });
});

it('retries when the call itself fails', async () => {
  rpc.mockImplementation(() => {
    throw new TypeError('Network request failed');
  });

  expect(await setDoseStatus('one', 'taken', 0)).toEqual({ result: 'retry' });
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
