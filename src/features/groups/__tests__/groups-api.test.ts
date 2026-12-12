import { supabase } from '@/lib/supabase';

import {
  createInvite,
  joinGroup,
  leaveGroup,
  previewInvite,
  removeMember,
} from '../groups-api';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;

beforeEach(() => rpc.mockReset());

it.each([
  [{ status: 'valid', group_name: 'Fern family' }, { status: 'valid', groupName: 'Fern family' }],
  [{ status: 'expired' }, { status: 'expired' }],
  [{ status: 'used_up' }, { status: 'used_up' }],
])('reads the preview %j', async (data, expected) => {
  rpc.mockResolvedValue({ data, error: null });

  expect(await previewInvite('abc')).toEqual(expected);
  expect(rpc).toHaveBeenCalledWith('preview_invite', { p_code: 'abc' });
});

it.each([
  [{ status: 'joined', group_id: 'fern' }, { status: 'joined', groupId: 'fern' }],
  [{ status: 'rate_limited' }, { status: 'rate_limited' }],
])('reads the join result %j', async (data, expected) => {
  rpc.mockResolvedValue({ data, error: null });

  expect(await joinGroup('abc')).toEqual(expected);
  expect(rpc).toHaveBeenCalledWith('join_group', { p_code: 'abc' });
});

it('leaves the invite limits to the database defaults', async () => {
  rpc.mockResolvedValue({
    data: { code: 'abc', expires_at: '2030-01-01T00:00:00Z', max_uses: 1, uses: 0 },
    error: null,
  });

  expect(await createInvite('fern')).toEqual({
    code: 'abc',
    expiresAt: '2030-01-01T00:00:00Z',
    maxUses: 1,
    uses: 0,
  });
  expect(rpc).toHaveBeenCalledWith('create_invite', { p_group_id: 'fern' });
});

it('passes database errors on', async () => {
  const error = { code: '42501' };
  rpc.mockResolvedValue({ data: null, error });

  await expect(leaveGroup('fern')).rejects.toBe(error);
  await expect(removeMember('fern', 'ari')).rejects.toBe(error);
  expect(rpc).toHaveBeenCalledWith('remove_member', { p_group_id: 'fern', p_user_id: 'ari' });
});
