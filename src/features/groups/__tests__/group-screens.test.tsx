import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, Share } from 'react-native';

import {
  createGroup,
  createInvite,
  fetchGroups,
  fetchMembers,
  joinGroup,
  leaveGroup,
  type Member,
  previewInvite,
  removeMember,
} from '../groups-api';
import { activeGroupKey } from '../groups-provider';

// The real routes, signed in as Rin, with the database functions replaced.

jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@/features/doses/live-doses', () => ({ watchGroupDoses: () => () => {} }));
jest.mock('@/features/reminders/engine', () => ({
  clearReminders: jest.fn(async () => {}),
  handleResponse: jest.fn(async () => {}),
  syncReminders: jest.fn(async () => null),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/auth/auth-provider', () => {
  const auth = {
    status: 'ready',
    profile: { id: 'rin', display_name: 'Rin', phone: null, timezone: 'UTC' },
    signOut: jest.fn(),
  };
  return { AuthProvider: ({ children }: { children: ReactNode }) => children, useAuth: () => auth };
});
jest.mock('../groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMembers: jest.fn(),
  createGroup: jest.fn(),
  createInvite: jest.fn(),
  previewInvite: jest.fn(),
  joinGroup: jest.fn(),
  leaveGroup: jest.fn(),
  removeMember: jest.fn(),
}));
jest.mock('@/features/doses/doses-api', () => ({ fetchDoses: jest.fn(async () => []) }));
jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));
jest.mock('@/features/settings/account-api', () => ({ deleteAccount: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const fern = { id: 'fern', name: 'Fern family' };
const oak = { id: 'oak', name: 'Oak family' };
const rin: Member = { userId: 'rin', name: 'Rin', isAdmin: true, timezone: 'UTC' };
const ari: Member = { userId: 'ari', name: 'Ari', isAdmin: false, timezone: 'UTC' };
const noDoses = 'No doses scheduled today.';
const offline = () => Promise.reject(new Error('offline'));
const refused = (code: string) => Promise.reject(Object.assign(new Error('refused'), { code }));

beforeEach(async () => {
  // Not resetAllMocks: that would also empty the storage mock's implementations.
  jest.restoreAllMocks();
  jest.clearAllMocks();
  [createGroup, createInvite, previewInvite, joinGroup, leaveGroup, removeMember].forEach((mock) =>
    jest.mocked(mock).mockReset(),
  );
  await AsyncStorage.clear();
  jest.mocked(fetchGroups).mockResolvedValue([fern]);
  jest.mocked(fetchMembers).mockResolvedValue([ari, rin]);
});

const press = (text: string) => fireEvent.press(screen.getByText(text));

async function open(url: string) {
  return renderRouter('./app', { initialUrl: url });
}

describe('tabs', () => {
  it('offers two places, Me and Family, and marks the current one', async () => {
    const router = await open('/today');
    await screen.findByText(noDoses);

    expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual([
      'Me',
      'Family',
    ]);
    expect(screen.getByRole('tab', { name: 'Me' })).toBeSelected();

    await fireEvent.press(screen.getByRole('tab', { name: 'Family' }));

    expect(await screen.findByLabelText('Ari, No doses today')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Family' })).toBeSelected();
    expect(router.getPathname()).toBe('/group');
  });

  it('brings up My medicines from its handle, and goes back', async () => {
    const router = await open('/today');
    await screen.findByText(noDoses);

    await fireEvent.press(screen.getByRole('button', { name: 'My medicines' }));

    expect(await screen.findByText('You have no medicines yet.')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
    await press('⌄ Back to my day');
    expect(router.getPathname()).toBe('/today');
  });

  it('opens Settings from the gear on Me', async () => {
    const router = await open('/today');
    await screen.findByText(noDoses);

    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));

    expect(await screen.findByText('Sign out')).toBeTruthy();
    expect(router.getPathname()).toBe('/settings');
  });

  it('keeps Sign out in Settings', async () => {
    await open('/settings');

    expect(await screen.findByLabelText('Rin. Edit profile')).toBeTruthy();
    expect(await screen.findByLabelText('Fern family, Manage')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled();
  });

  it('offers someone without a group to create or join one on Me', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([]);
    const router = await open('/today');

    await fireEvent.press(await screen.findByText('Create a group'));

    expect(await screen.findByLabelText('Group name')).toBeTruthy();
    expect(router.getPathname()).toBe('/group/create');
  });

  it('offers a retry, not an empty state, when the groups cannot be read', async () => {
    jest.mocked(fetchGroups).mockImplementation(offline);
    await open('/group');

    expect(await screen.findByText("Couldn't load your group.")).toBeTruthy();
    expect(screen.queryByText("You haven't joined a group yet.")).toBeNull();

    jest.mocked(fetchGroups).mockResolvedValue([fern]);
    await press('Try again');

    expect(await screen.findByText('Ari')).toBeTruthy();
    expect(screen.queryByText("Couldn't load your group.")).toBeNull();
  });

  it('shows that groups are loading', async () => {
    jest.mocked(fetchGroups).mockReturnValue(new Promise(() => {}));
    await open('/group');

    expect(await screen.findByText('Loading your groups…')).toBeTruthy();
  });
});

describe('managing the group', () => {
  it('lists you first and names the admin', async () => {
    await open('/group/manage');
    await screen.findByText('Ari');

    expect(screen.getAllByText(/^(Rin · You|Ari)$/).map((row) => row.props.children)).toEqual([
      'Rin · You',
      'Ari',
    ]);
    expect(screen.getByText('Admin')).toBeTruthy();
  });

  it('says when you are the only member', async () => {
    jest.mocked(fetchMembers).mockResolvedValue([rin]);
    await open('/group/manage');

    expect(await screen.findByText("You're the first member.")).toBeTruthy();
  });

  it('offers a retry when members cannot be read', async () => {
    jest.mocked(fetchMembers).mockImplementationOnce(offline);
    await open('/group/manage');

    await fireEvent.press(await screen.findByText('Reload members'));

    expect(await screen.findByText('Ari')).toBeTruthy();
  });

  it('switches group and remembers the choice', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    await open('/group/manage');
    await screen.findByText('Ari');
    jest.mocked(fetchMembers).mockResolvedValue([rin, { ...ari, userId: 'kai', name: 'Kai' }]);

    await press('Fern family ▾');
    await press('Oak family');

    expect(await screen.findByText('Kai')).toBeTruthy();
    expect(screen.getByText('Oak family ▾')).toBeTruthy();
    expect(await AsyncStorage.getItem(activeGroupKey('rin'))).toBe('oak');
  });

  it('keeps the old group when switching fails', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    await open('/group/manage');
    await screen.findByText('Ari');
    jest.mocked(fetchMembers).mockImplementation(offline);

    await press('Fern family ▾');
    await press('Oak family');

    expect(await screen.findByText("Couldn't switch to Oak family. Try again.")).toBeTruthy();
    expect(screen.getByText('Fern family ▾')).toBeTruthy();
    expect(screen.getByText('Ari')).toBeTruthy();
  });

  it('opens on the group chosen last time', async () => {
    await AsyncStorage.setItem(activeGroupKey('rin'), 'oak');
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    await open('/group/manage');

    expect(await screen.findByText('Oak family ▾')).toBeTruthy();
  });
});

describe('removing a member', () => {
  it('is offered to admins only', async () => {
    jest.mocked(fetchMembers).mockResolvedValue([
      { ...rin, isAdmin: false },
      { ...ari, isAdmin: true },
    ]);
    await open('/group/manage');
    await screen.findByText('Ari');

    expect(screen.queryByText('Remove')).toBeNull();
  });

  it('warns what is deleted, then removes and reloads', async () => {
    jest.mocked(removeMember).mockResolvedValue();
    await open('/group/manage');

    await fireEvent.press(await screen.findByRole('button', { name: 'Remove Ari' }));
    expect(screen.getByText(/This deletes their medicines and doses in this group/)).toBeTruthy();
    await press('Keep Ari');
    expect(removeMember).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Ari' }));
    jest.mocked(fetchMembers).mockResolvedValue([rin]);
    await press('Remove Ari');

    expect(await screen.findByText("You're the first member.")).toBeTruthy();
    expect(removeMember).toHaveBeenCalledWith('fern', 'ari');
    expect(screen.queryByText('Ari')).toBeNull();
  });

  it('keeps the confirmation open when it fails', async () => {
    jest.mocked(removeMember).mockImplementation(offline);
    await open('/group/manage');

    await fireEvent.press(await screen.findByRole('button', { name: 'Remove Ari' }));
    await press('Remove Ari');

    expect(await screen.findByText("Couldn't remove Ari. Try again.")).toBeTruthy();
  });

  it('just reloads when they have already left', async () => {
    jest.mocked(removeMember).mockImplementation(() => refused('PT404'));
    await open('/group/manage');

    await fireEvent.press(await screen.findByRole('button', { name: 'Remove Ari' }));
    jest.mocked(fetchMembers).mockResolvedValue([rin]);
    await press('Remove Ari');

    expect(await screen.findByText("You're the first member.")).toBeTruthy();
  });
});

describe('leaving', () => {
  it('warns that your medicines there are deleted, and can be cancelled', async () => {
    await open('/group/manage');

    await fireEvent.press(await screen.findByText('Leave Fern family'));

    expect(screen.getByText(/This deletes your medicines and doses in this group/)).toBeTruthy();
    await press('Stay');
    expect(leaveGroup).not.toHaveBeenCalled();
  });

  it('says the group goes too when you are its only member', async () => {
    jest.mocked(fetchMembers).mockResolvedValue([rin]);
    await open('/group/manage');

    await fireEvent.press(await screen.findByText('Leave Fern family'));

    expect(screen.getByText(/the group will be deleted/)).toBeTruthy();
  });

  it('leaves and shows the empty state', async () => {
    jest.mocked(leaveGroup).mockResolvedValue();
    await open('/group/manage');
    await fireEvent.press(await screen.findByText('Leave Fern family'));
    jest.mocked(fetchGroups).mockResolvedValue([]);

    await press('Leave group');

    expect(await screen.findByText("You haven't joined a group yet.")).toBeTruthy();
    expect(leaveGroup).toHaveBeenCalledWith('fern');
  });

  it('keeps you in the group when it fails', async () => {
    jest.mocked(leaveGroup).mockImplementation(offline);
    await open('/group/manage');
    await fireEvent.press(await screen.findByText('Leave Fern family'));

    await press('Leave group');

    expect(await screen.findByText("Couldn't leave the group. Try again.")).toBeTruthy();
    expect(screen.getByText('Ari')).toBeTruthy();
  });
});

describe('creating a group', () => {
  async function openCreate() {
    const router = await open('/group/manage');
    await fireEvent.press(await screen.findByText('Create group'));
    await screen.findByLabelText('Group name');
    return router;
  }

  // The tab's own "Create group" button stays mounted behind the modal.
  const submit = () => fireEvent.press(screen.getAllByText('Create group').at(-1)!);

  it('asks for a name', async () => {
    await openCreate();

    await submit();

    expect(screen.getByText('Enter a group name.')).toBeTruthy();
    expect(createGroup).not.toHaveBeenCalled();
  });

  it('keeps the name on failure, then selects the new group and opens Today', async () => {
    jest.mocked(createGroup).mockImplementationOnce(offline).mockResolvedValue(oak);
    const router = await openCreate();
    await fireEvent.changeText(screen.getByLabelText('Group name'), ' Oak family ');

    await submit();
    expect(await screen.findByText("Couldn't create the group.")).toBeTruthy();
    expect(screen.getByLabelText('Group name').props.value).toBe(' Oak family ');

    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    await press('Try again');

    expect(await screen.findByText(noDoses)).toBeTruthy();
    expect(screen.getByText('Oak family')).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
    expect(createGroup).toHaveBeenLastCalledWith('Oak family');
  });

  it('asks before discarding a typed name', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const router = await openCreate();
    await fireEvent.changeText(screen.getByLabelText('Group name'), 'Oak');

    await fireEvent.press(screen.getByLabelText('Close'));

    expect(alert).toHaveBeenCalledWith('Discard your changes?', undefined, expect.any(Array));
    expect(router.getPathname()).toBe('/group/create');
    const discard = alert.mock.calls[0][2]!.find((button) => button.text === 'Discard')!;
    await act(async () => discard.onPress!());
    expect(router.getPathname()).toBe('/group/manage');
  });
});

describe('joining with a code', () => {
  async function check(code: string) {
    const router = await open('/group/join');
    await fireEvent.changeText(await screen.findByLabelText('Invite code'), code);
    await press('Check code');
    return router;
  }

  it('asks for a code', async () => {
    await check('   ');

    expect(screen.getByText('Enter the code from your invite.', { exact: true })).toBeTruthy();
    expect(previewInvite).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid', 'Check the code and try again.'],
    ['expired', 'This invite has expired. Ask for a new invite.'],
    ['used_up', 'This invite has been used up. Ask for a new invite.'],
    ['rate_limited', 'Too many attempts. Try again later.'],
  ] as const)('explains a code that is %s', async (status, message) => {
    jest.mocked(previewInvite).mockResolvedValue({ status });
    await check('abc');

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText(/^Join .* family$/)).toBeNull();
  });

  it.each([
    ['expired', 'This invite has expired. Ask for a new invite.'],
    ['used_up', 'This invite has been used up. Ask for a new invite.'],
  ] as const)('does not join when the code is %s by the time you confirm', async (status, message) => {
    jest.mocked(previewInvite).mockResolvedValue({ status: 'valid', groupName: 'Oak family' });
    jest.mocked(joinGroup).mockResolvedValue({ status });
    const router = await check('abc');

    await fireEvent.press(await screen.findByText('Join Oak family'));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText('Join Oak family')).toBeNull();
    expect(router.getPathname()).toBe('/group/join');
  });

  it('takes a pasted link, joins, and selects that group', async () => {
    jest.mocked(previewInvite).mockResolvedValue({ status: 'valid', groupName: 'Oak family' });
    jest.mocked(joinGroup).mockResolvedValue({ status: 'joined', groupId: 'oak' });
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    const router = await check('Join us: medapp://group/join?code=abc123 ');

    await fireEvent.press(await screen.findByText('Join Oak family'));

    expect(await screen.findByText(noDoses)).toBeTruthy();
    expect(screen.getByText('Oak family')).toBeTruthy();
    expect(router.getPathname()).toBe('/today');
    expect(previewInvite).toHaveBeenCalledWith('abc123');
    expect(joinGroup).toHaveBeenCalledWith('abc123');
  });

  it('forgets the preview when the code changes', async () => {
    jest.mocked(previewInvite).mockResolvedValue({ status: 'valid', groupName: 'Oak family' });
    await check('abc');
    await screen.findByText('Join Oak family');

    await fireEvent.changeText(screen.getByLabelText('Invite code'), 'abcd');

    expect(screen.queryByText('Join Oak family')).toBeNull();
    expect(screen.getByText('Check code')).toBeTruthy();
  });

  it('opens the group of an existing member', async () => {
    jest.mocked(previewInvite).mockResolvedValue({ status: 'member', groupName: 'Oak family' });
    jest.mocked(joinGroup).mockResolvedValue({ status: 'member', groupId: 'oak' });
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    const router = await check('abc');

    await fireEvent.press(await screen.findByText('Open group'));

    expect(await screen.findByText(/^Oak family · /)).toBeTruthy();
    expect(router.getPathname()).toBe('/group');
  });

  it('keeps the code and retries after a network failure', async () => {
    jest
      .mocked(previewInvite)
      .mockImplementationOnce(offline)
      .mockResolvedValue({ status: 'valid', groupName: 'Oak family' });
    jest
      .mocked(joinGroup)
      .mockImplementationOnce(offline)
      .mockResolvedValue({ status: 'joined', groupId: 'fern' });
    await check('abc');

    expect(await screen.findByText("Couldn't check the invite.")).toBeTruthy();
    expect(screen.getByLabelText('Invite code').props.value).toBe('abc');
    await press('Try again');
    await fireEvent.press(await screen.findByText('Join Oak family'));
    expect(await screen.findByText("Couldn't join the group.")).toBeTruthy();
    await press('Try again');

    expect(await screen.findByText(noDoses)).toBeTruthy();
  });
});

describe('inviting', () => {
  const invite = () => ({
    code: 'abc123',
    expiresAt: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
    maxUses: 1,
    uses: 0,
  });

  async function openInvite() {
    await open('/group/manage');
    await fireEvent.press(await screen.findByText('Invite'));
    await screen.findByText('Create an invite for someone in your family.');
  }

  it('creates a code, then shares it with the Android share sheet or copies it', async () => {
    jest.mocked(createInvite).mockResolvedValue(invite());
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await openInvite();
    expect(createInvite).not.toHaveBeenCalled();

    await press('Create invite');

    expect(await screen.findByText('abc123')).toBeTruthy();
    expect(screen.getByText(/^Valid until /)).toBeTruthy();
    expect(createInvite).toHaveBeenCalledWith('fern');

    await press('Share invite link');
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toContain('medapp://group/join?code=abc123');
    expect(message).toContain('Fern family');

    await press('Copy code');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('abc123');
    expect(await screen.findByText('Code copied')).toBeTruthy();
  });

  it('keeps copying available when sharing fails', async () => {
    jest.mocked(createInvite).mockResolvedValue(invite());
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('no share target'));
    await openInvite();
    await press('Create invite');

    await fireEvent.press(await screen.findByText('Share invite link'));

    expect(await screen.findByText(/Couldn't open sharing/)).toBeTruthy();
    expect(screen.getByText('Copy code')).toBeTruthy();
  });

  it('offers a new code once the shown one has expired', async () => {
    jest.mocked(createInvite).mockResolvedValue({ ...invite(), expiresAt: '2020-01-01T00:00:00Z' });
    const share = jest.spyOn(Share, 'share');
    await openInvite();
    await press('Create invite');

    await fireEvent.press(await screen.findByText('Share invite link'));

    expect(screen.getByText('This invite has expired.')).toBeTruthy();
    expect(screen.getByText('Create new invite')).toBeTruthy();
    expect(share).not.toHaveBeenCalled();
  });

  it('offers a retry when the invite cannot be created', async () => {
    jest.mocked(createInvite).mockImplementationOnce(offline).mockResolvedValue(invite());
    await openInvite();

    await press('Create invite');
    expect(await screen.findByText("Couldn't create an invite.")).toBeTruthy();
    await press('Try again');

    expect(await screen.findByText('abc123')).toBeTruthy();
  });
});

describe('family tab', () => {
  it('shows everyone, you first, and opens Manage group', async () => {
    const router = await open('/group');
    await screen.findByLabelText('Ari, No doses today');

    expect(screen.getByLabelText('Rin · You, No doses today')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Manage group' }));

    expect(await screen.findByText('Members')).toBeTruthy();
    expect(router.getPathname()).toBe('/group/manage');
  });

  it('offers to create or join when there is no group', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([]);
    const router = await open('/group');

    await fireEvent.press(await screen.findByText('Join with a code'));

    expect(await screen.findByLabelText('Invite code')).toBeTruthy();
    expect(router.getPathname()).toBe('/group/join');
  });
});
