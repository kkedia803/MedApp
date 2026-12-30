import { supabase } from '@/lib/supabase';

import { inGroup } from '../../../../jest/people';
import { canAddFor, circleOf, groupsSeeing, idsIn, listNames, mayEdit, membersOf } from '../circle';
import { fetchCare, setCanEdit } from '../permissions-api';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

const viewer = { id: 'rin', name: 'Rin', timezone: 'UTC' };
const person = (userId: string, name: string) => ({ userId, name, isAdmin: false, timezone: 'UTC' });
const rin = person('rin', 'Rin');
const ari = person('ari', 'Ari');
const zed = person('zed', 'Zed');
const none = { editors: [], editable: [] };

it('lists you first, once each, and is there for you with no group', () => {
  const circle = circleOf(
    viewer,
    [...inGroup('fern', [zed, ari, rin]), ...inGroup('oak', [ari, rin])],
    none,
  );

  expect(circle.people.map((each) => each.userId)).toEqual(['rin', 'ari', 'zed']);
  expect(membersOf(circle, 'oak').map((each) => each.userId)).toEqual(['rin', 'ari']);
  expect(idsIn(circle, { userId: 'zed', groupId: 'oak' })).toEqual(['zed', 'rin', 'ari']);
  expect(circleOf(viewer, [], none).people.map((each) => each.userId)).toEqual(['rin']);
});

it('lets you edit your own, and others only when they allow it', () => {
  const circle = circleOf(viewer, inGroup('fern', [ari, zed, rin]), {
    editors: ['zed'],
    editable: ['ari'],
  });

  expect(['rin', 'ari', 'zed'].map((id) => mayEdit(circle, id))).toEqual([true, true, false]);
});

it('cannot add for someone who allows it but shows you nothing', () => {
  const allowed = { editors: [], editable: ['ari', 'zed'] };
  const circle = circleOf(viewer, inGroup('fern', [rin, ari, zed], { ari: false, zed: null }), allowed);

  expect(canAddFor(circle, 'ari')).toBe(false);
  // Not asked yet: a medicine added in that group is seen there.
  expect(canAddFor(circle, 'zed')).toBe(true);
  expect(canAddFor(circle, 'rin')).toBe(true);
});

describe('which of your groups see a medicine', () => {
  const memberships = (fern: boolean | null, oak: boolean | null) => [
    ...inGroup('fern', [rin], { rin: fern }),
    // Joined later than Fern.
    ...inGroup('oak', [rin], { rin: oak }).map((each) => ({ ...each, joinedAt: 9 })),
  ];
  const seeing = (fern: boolean | null, oak: boolean | null, home?: string | null) =>
    groupsSeeing(circleOf(viewer, memberships(fern, oak), none), 'rin', home);

  it('is every group shown to, and an unanswered one only for what was added in it', () => {
    expect(seeing(true, true, 'fern')).toEqual(['fern', 'oak']);
    expect(seeing(null, true, 'oak')).toEqual(['oak']);
    expect(seeing(null, true, 'fern')).toEqual(['fern', 'oak']);
    expect(seeing(false, false, 'fern')).toEqual([]);
    expect(seeing(null, null, null)).toEqual([]);
  });

  it('for a new one, follows the home the server will choose', () => {
    expect(seeing(true, null)).toEqual(['fern']);
    expect(seeing(null, true)).toEqual(['oak']);
    expect(seeing(null, null)).toEqual(['fern']);
    expect(seeing(false, null)).toEqual(['oak']);
    expect(seeing(false, false)).toEqual([]);
  });
});

it('joins names as they are said', () => {
  expect([[], ['A'], ['A', 'B'], ['A', 'B', 'C']].map((names) => listNames(names, 'and'))).toEqual([
    '',
    'A',
    'A and B',
    'A, B and C',
  ]);
});

it('reads who may edit whom, both ways, and changes only your own', async () => {
  const eq = jest.fn(async () => ({
    data: [
      { owner_id: 'rin', editor_id: 'ari' },
      { owner_id: 'zed', editor_id: 'rin' },
    ],
    error: null,
  }));
  jest.mocked(supabase.from).mockReturnValue({ select: () => ({ eq }) } as never);

  expect(await fetchCare('rin')).toEqual({ editors: ['ari'], editable: ['zed'] });
  expect(eq).toHaveBeenCalledWith('can_edit', true);

  const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
  rpc.mockResolvedValue({ error: null });
  await setCanEdit('ari', false);
  expect(rpc).toHaveBeenCalledWith('set_care_permission', { p_user_id: 'ari', p_can_edit: false });
});
