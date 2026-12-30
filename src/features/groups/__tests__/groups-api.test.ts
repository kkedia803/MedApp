import { supabase } from '@/lib/supabase';

import {
  createGroup,
  createInvite,
  fetchMemberships,
  joinGroup,
  leaveGroup,
  previewInvite,
  removeMember,
  setGroupSharing,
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

it('creates a group without taking in medicines that have none', async () => {
  rpc.mockResolvedValue({ data: { id: 'oak', name: 'Oak' }, error: null });

  expect(await createGroup('Oak')).toEqual({ id: 'oak', name: 'Oak' });
  expect(rpc).toHaveBeenCalledWith('create_group', { p_name: 'Oak', p_adopt: false });
});

it('shows medicines to a group, or not', async () => {
  rpc.mockResolvedValue({ error: null });

  await setGroupSharing('fern', false);

  expect(rpc).toHaveBeenCalledWith('set_group_sharing', { p_group_id: 'fern', p_share: false });
});

it('reads everyone in every group, with their switch', async () => {
  jest.mocked(supabase.from).mockReturnValue({
    select: async () => ({
      data: [
        {
          group_id: 'fern',
          user_id: 'ari',
          role: 'admin',
          joined_at: '2030-01-01T00:00:00Z',
          shares_medicines: null,
          profiles: { display_name: 'Ari', timezone: 'UTC' },
        },
      ],
      error: null,
    }),
  } as never);

  expect(await fetchMemberships()).toEqual([
    {
      groupId: 'fern',
      userId: 'ari',
      name: 'Ari',
      isAdmin: true,
      timezone: 'UTC',
      joinedAt: Date.UTC(2030, 0, 1),
      shares: null,
    },
  ]);
});

it('passes database errors on', async () => {
  const error = { code: '42501' };
  rpc.mockResolvedValue({ data: null, error });

  await expect(leaveGroup('fern')).rejects.toBe(error);
  await expect(removeMember('fern', 'ari')).rejects.toBe(error);
  expect(rpc).toHaveBeenCalledWith('remove_member', { p_group_id: 'fern', p_user_id: 'ari' });
});
