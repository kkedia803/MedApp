import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, Share } from 'react-native';

import {
  createGroup,
  createInvite,
  fetchGroups,
  fetchMemberships,
  joinGroup,
  leaveGroup,
  type Member,
  previewInvite,
  removeMember,
  setGroupSharing,
} from '../groups-api';
import { fetchDoses } from '@/features/doses/doses-api';
import { fetchMedicines } from '@/features/medicines/medicines-api';
import { fetchCare, setCanEdit } from '@/features/permissions/permissions-api';
import { activeGroupKey } from '../groups-provider';
import { inGroup } from '../../../../jest/people';

// The real routes, signed in as Rin, with the database functions replaced.

jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@/features/doses/live-doses', () => ({ watchDoses: () => () => {} }));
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
  fetchMemberships: jest.fn(),
  setGroupSharing: jest.fn(),
  createGroup: jest.fn(),
  createInvite: jest.fn(),
  previewInvite: jest.fn(),
  joinGroup: jest.fn(),
  leaveGroup: jest.fn(),
  removeMember: jest.fn(),
}));
jest.mock('@/features/doses/doses-api', () => ({ fetchDoses: jest.fn(async () => []) }));
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(),
  setCanEdit: jest.fn(),
}));
jest.mock('@/features/medicines/medicines-api', () => ({ fetchMedicines: jest.fn(async () => []) }));
jest.mock('@/features/settings/account-api', () => ({ deleteAccount: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const fern = { id: 'fern', name: 'Fern family' };
const oak = { id: 'oak', name: 'Oak family' };
const rin: Member = { userId: 'rin', name: 'Rin', isAdmin: true, timezone: 'UTC' };
const ari: Member = { userId: 'ari', name: 'Ari', isAdmin: false, timezone: 'UTC' };
const kai: Member = { userId: 'kai', name: 'Kai', isAdmin: false, timezone: 'UTC' };
/** Ari may edit Rin's medicines; Rin may edit Kai's. */
const care = { editors: ['ari'], editable: ['kai'] };
/** Everyone in Fern and, if given, Oak. */
const people = (
  fernPeople: Member[] = [ari, rin],
  shares: Record<string, boolean | null> = {},
  oakPeople: Member[] = [],
) => [...inGroup('fern', fernPeople, shares), ...inGroup('oak', oakPeople, shares)];
const noDoses = 'No doses scheduled today.';
const offline = () => Promise.reject(new Error('offline'));

beforeEach(async () => {
  // Not resetAllMocks: that would also empty the storage mock's implementations.
  jest.restoreAllMocks();
  jest.clearAllMocks();
  [createGroup, createInvite, previewInvite, joinGroup, leaveGroup, removeMember].forEach((mock) =>
    jest.mocked(mock).mockReset(),
  );
  jest.mocked(setGroupSharing).mockReset().mockResolvedValue();
  jest.mocked(setCanEdit).mockReset().mockResolvedValue();
  jest.mocked(fetchCare).mockReset().mockResolvedValue(care);
  jest.mocked(fetchDoses).mockReset().mockResolvedValue([]);
  await AsyncStorage.clear();
  jest.mocked(fetchGroups).mockResolvedValue([fern]);
  jest.mocked(fetchMemberships).mockResolvedValue(people());
});

const press = (text: string) => fireEvent.press(screen.getByText(text));

async function open(url: string) {
  return renderRouter('./app', { initialUrl: url });
}

describe('tabs', () => {
  it('offers Me, My medicines and Family in one bar, and marks the current one', async () => {
    const router = await open('/today');
    await screen.findByText(noDoses);

    expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual([
      'Me',
      'My medicines',
      'Family',
    ]);
    expect(screen.getByRole('tab', { name: 'Me' })).toBeSelected();

    await fireEvent.press(screen.getByRole('tab', { name: 'My medicines' }));
    expect(await screen.findByText('You have no medicines yet.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'My medicines' })).toBeSelected();
    expect(router.getPathname()).toBe('/medicines');

    await fireEvent.press(screen.getByRole('tab', { name: 'Family' }));
    expect(await screen.findByLabelText('Ari, No doses today')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Family' })).toBeSelected();
    expect(router.getPathname()).toBe('/group');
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
    expect(await screen.findByLabelText('Groups, You are in 1 group')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled();
  });

  it('works on Me and My medicines without any group', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([]);
    jest.mocked(fetchMemberships).mockResolvedValue([]);
    const router = await open('/today');

    expect(await screen.findByText(noDoses)).toBeTruthy();
    expect(fetchDoses).toHaveBeenLastCalledWith(['rin'], expect.any(Number));

    await fireEvent.press(screen.getByRole('tab', { name: 'My medicines' }));
    expect(await screen.findByText('You have no medicines yet.')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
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

describe('your groups', () => {
  it('has a card for each, saying whether it sees your medicines', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    jest.mocked(fetchMemberships).mockResolvedValue(
      people([ari, rin], {}, [{ ...rin, isAdmin: false }, kai]).map((each) =>
        each.groupId === 'oak' && each.userId === 'rin' ? { ...each, shares: null } : each,
      ),
    );
    const router = await open('/groups');

    expect(
      await screen.findByLabelText('Fern family, 2 people, You show your medicines here'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Oak family, 2 people, Show your medicines here?')).toBeTruthy();
    expect(screen.getByText("You haven't chosen yet.")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Choose for Oak family'));
    expect(await screen.findByText('Show my medicines to this group')).toBeTruthy();
    expect(router.getPathname()).toBe('/groups/oak');
  });

  it('says what a group is for when you have none', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([]);
    jest.mocked(fetchMemberships).mockResolvedValue([]);
    await open('/groups');

    expect(await screen.findByText('Your medicines, reminders and history work without one.')).toBeTruthy();
    expect(screen.getByText('help with them, only if you allow it')).toBeTruthy();
    expect(screen.getByText('Create group')).toBeTruthy();
  });
});

describe('one group', () => {
  const openGroup = async () => {
    const router = await open('/groups/fern');
    await screen.findByText(/^(1 person|\d+ people)/);
    return router;
  };

  it('splits people by what they may do with your medicines', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari, kai]));
    const router = await openGroup();

    expect(screen.getByText('3 people · you are the admin')).toBeTruthy();
    expect(screen.getByText('Can edit my medicines')).toBeTruthy();
    expect(screen.getByLabelText('Ari')).toBeTruthy();
    expect(screen.getByText('Can view only')).toBeTruthy();
    expect(screen.getByLabelText('Kai, You can edit theirs')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Ari'));
    expect(await screen.findByText('My medicines: what can Ari do?')).toBeTruthy();
    expect(router.getPathname()).toBe('/people/ari');
  });

  it('asks before showing, and names who could then change them', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { rin: false }));
    await openGroup();
    expect(screen.getByRole('checkbox', { name: 'Show my medicines to this group' })).not.toBeChecked();
    expect(screen.getByText(/older MedApp show nothing for you/)).toBeTruthy();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Show my medicines to this group' }));
    expect(setGroupSharing).not.toHaveBeenCalled();
    expect(screen.getByText(/history\. Ari can also change them\./)).toBeTruthy();
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari]));
    await press('Show my medicines');

    expect(setGroupSharing).toHaveBeenCalledWith('fern', true);
    expect(await screen.findByText(/Everyone here can see all your medicines/)).toBeTruthy();
  });

  it('stops showing at once', async () => {
    await openGroup();
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { rin: false }));

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Show my medicines to this group' }));

    expect(setGroupSharing).toHaveBeenCalledWith('fern', false);
    expect(await screen.findByText(/This group is shown none of your medicines/)).toBeTruthy();
  });

  it('offers both answers while none has been given, and keeps the choice on failure', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { rin: null }));
    jest.mocked(setGroupSharing).mockImplementationOnce(offline);
    await openGroup();

    await press("Don't show");

    expect(setGroupSharing).toHaveBeenCalledWith('fern', false);
    expect(await screen.findByText("Couldn't save this setting.")).toBeTruthy();
    expect(screen.getByText(/You haven't chosen yet/)).toBeTruthy();
  });

  it('warns that your medicines stay with you, then leaves', async () => {
    jest.mocked(leaveGroup).mockResolvedValue();
    await openGroup();

    await press('Leave Fern family');
    expect(screen.getByText(/Your medicines and history stay with you\./)).toBeTruthy();
    await press('Stay');
    expect(leaveGroup).not.toHaveBeenCalled();

    await press('Leave Fern family');
    jest.mocked(fetchGroups).mockResolvedValue([]);
    jest.mocked(fetchMemberships).mockResolvedValue([]);
    await press('Leave group');

    expect(await screen.findByText('No group yet')).toBeTruthy();
    expect(leaveGroup).toHaveBeenCalledWith('fern');
  });

  it('says the group goes too when you are its only member, and keeps you on failure', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin]));
    jest.mocked(leaveGroup).mockImplementation(offline);
    await openGroup();
    expect(screen.getByText("You're the first member.")).toBeTruthy();

    await press('Leave Fern family');
    expect(screen.getByText(/the group will be deleted/)).toBeTruthy();
    await press('Leave group');

    expect(await screen.findByText("Couldn't leave the group. Try again.")).toBeTruthy();
  });
});

describe('one person', () => {
  const openPerson = async (id: string) => {
    await open(`/people/${id}`);
    await screen.findByText(/^My medicines: what can/);
  };
  const option = (name: RegExp) => screen.getByRole('radio', { name });

  it('shows and changes what they may do with your medicines', async () => {
    await openPerson('ari');
    expect(screen.getByText('In Fern family')).toBeTruthy();
    expect(option(/^Can edit my medicines/)).toBeChecked();
    expect(screen.getByLabelText('You can view only, Ari decides this')).toBeTruthy();

    jest.mocked(fetchCare).mockResolvedValue({ ...care, editors: [] });
    await fireEvent.press(option(/^Can view/));

    expect(setCanEdit).toHaveBeenCalledWith('ari', false);
    expect(option(/^Can view/)).toBeChecked();
  });

  it('keeps the old choice when it cannot be saved', async () => {
    jest.mocked(setCanEdit).mockImplementation(offline);
    await openPerson('ari');

    await fireEvent.press(option(/^Can view/));

    expect(await screen.findByText("Couldn't save this setting.")).toBeTruthy();
    expect(option(/^Can edit my medicines/)).toBeChecked();
  });

  it('says when they see nothing of yours', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { rin: false }));
    await openPerson('ari');

    expect(screen.getByText(/Ari sees none of your medicines yet/)).toBeTruthy();
  });

  it('lets an admin remove them, saying their medicines stay', async () => {
    jest.mocked(removeMember).mockResolvedValue();
    await openPerson('ari');

    await press('Remove Ari from Fern family');
    expect(screen.getByText(/Their medicines stay with them\./)).toBeTruthy();
    await press('Keep Ari');
    expect(removeMember).not.toHaveBeenCalled();

    await press('Remove Ari from Fern family');
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin]));
    await press('Remove Ari');

    expect(await screen.findByText('You no longer share a group with this person.')).toBeTruthy();
    expect(removeMember).toHaveBeenCalledWith('fern', 'ari');
  });

  it('keeps the confirmation open when removing fails', async () => {
    jest.mocked(removeMember).mockImplementation(offline);
    await openPerson('ari');

    await press('Remove Ari from Fern family');
    await press('Remove Ari');

    expect(await screen.findByText("Couldn't remove Ari. Try again.")).toBeTruthy();
  });

  it('offers removing to admins only', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(
      people([{ ...rin, isAdmin: false }, { ...ari, isAdmin: true }]),
    );
    await openPerson('ari');

    expect(screen.queryByText(/^Remove Ari/)).toBeNull();
  });
});

describe('who can edit my medicines', () => {
  it('lists everyone once, by what they may do', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari, kai], {}, [rin, ari]));
    await open('/people');

    expect(await screen.findAllByLabelText('Ari')).toHaveLength(1);
    expect(screen.getByLabelText('Kai')).toBeTruthy();
    expect(screen.getByText('Can edit')).toBeTruthy();
    expect(screen.getByText('View only')).toBeTruthy();
  });
});

describe('after joining or creating', () => {
  const welcome = async () => {
    const router = await open('/group/welcome?groupId=fern');
    await screen.findByText('Who may edit your medicines?');
    return router;
  };

  it('asks what the group sees, on by default, and lets nobody new edit', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari, kai], { rin: null }));
    const router = await welcome();

    expect(screen.getByRole('checkbox', { name: 'Show my medicines to Fern family' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Kai' })).not.toBeChecked();
    // Already allowed, from another group.
    expect(screen.getByRole('checkbox', { name: 'Ari' })).toBeChecked();
    expect(setGroupSharing).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Kai' }));
    await press('Save');

    expect(setGroupSharing).toHaveBeenCalledWith('fern', true);
    expect(jest.mocked(setCanEdit).mock.calls).toEqual([['kai', true]]);
    await act(async () => {});
    expect(router.getPathname()).toBe('/today');
  });

  it('shows nothing and allows nobody when left for later', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { rin: null }));
    const router = await welcome();

    await press('Not now');

    expect(setGroupSharing).not.toHaveBeenCalled();
    expect(setCanEdit).not.toHaveBeenCalled();
    expect(router.getPathname()).toBe('/today');
  });

  it('stays, with the choices, when saving fails', async () => {
    jest.mocked(setGroupSharing).mockImplementation(offline);
    const router = await welcome();

    await press('Save');

    expect(await screen.findByText("Couldn't save. Try again.")).toBeTruthy();
    expect(router.getPathname()).toBe('/group/welcome');
  });
});

describe('creating a group', () => {
  async function openCreate() {
    const router = await open('/groups');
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

  it('keeps the name on failure, then selects the new group and asks about sharing', async () => {
    jest.mocked(createGroup).mockImplementationOnce(offline).mockResolvedValue(oak);
    const router = await openCreate();
    await fireEvent.changeText(screen.getByLabelText('Group name'), ' Oak family ');

    await submit();
    expect(await screen.findByText("Couldn't create the group.")).toBeTruthy();
    expect(screen.getByLabelText('Group name').props.value).toBe(' Oak family ');

    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    jest.mocked(fetchMemberships).mockResolvedValue(people([ari, rin], {}, [rin]));
    await press('Try again');

    expect(await screen.findByText(/Nobody else is here yet/)).toBeTruthy();
    expect(router.getPathname()).toBe('/group/welcome');
    expect(await AsyncStorage.getItem(activeGroupKey('rin'))).toBe('oak');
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
    expect(router.getPathname()).toBe('/groups');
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

  it('takes a pasted link, joins, selects that group and asks about sharing', async () => {
    jest.mocked(previewInvite).mockResolvedValue({ status: 'valid', groupName: 'Oak family' });
    jest.mocked(joinGroup).mockResolvedValue({ status: 'joined', groupId: 'oak' });
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    jest.mocked(fetchMemberships).mockResolvedValue(people([ari, rin], {}, [rin, kai]));
    const router = await check('Join us: medapp://group/join?code=abc123 ');

    await fireEvent.press(await screen.findByText('Join Oak family'));

    expect(await screen.findByText("You're in Oak family")).toBeTruthy();
    expect(router.getPathname()).toBe('/group/welcome');
    expect(await AsyncStorage.getItem(activeGroupKey('rin'))).toBe('oak');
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

    expect(await screen.findByText('Who may edit your medicines?')).toBeTruthy();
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
    await open('/groups/fern');
    await fireEvent.press(await screen.findByText('Invite someone'));
    await screen.findByText('Create an invite for someone in your family.');
    expect(screen.getByText("Not edit anyone's medicines, until that person allows it")).toBeTruthy();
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
  it('shows everyone, you first, and opens the group to manage it', async () => {
    const router = await open('/group');
    await screen.findByLabelText('Ari, No doses today');

    expect(screen.getByLabelText('Rin · You, No doses today')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Manage group' }));

    expect(await screen.findByText('Show my medicines to this group')).toBeTruthy();
    expect(router.getPathname()).toBe('/groups/fern');
  });

  it('shows one group at a time, with chips to change it', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], {}, [rin, kai]));
    await open('/group');
    await screen.findByLabelText('Ari, No doses today');
    expect(screen.queryByLabelText(/^Kai/)).toBeNull();

    await fireEvent.press(screen.getByRole('radio', { name: 'Oak family' }));

    expect(await screen.findByLabelText('Kai, No doses today')).toBeTruthy();
    expect(screen.queryByLabelText(/^Ari/)).toBeNull();
  });

  it('never says "no doses" or "all on track" for someone not shown to the group', async () => {
    jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { ari: null }));
    await open('/group');

    expect(await screen.findByLabelText('Ari, Not shown to this group')).toBeTruthy();
    expect(screen.queryByText('All on track')).toBeNull();
    expect(screen.queryByText(/nobody has missed a dose/)).toBeNull();
  });

  it('offers to create or join when there is no group', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([]);
    const router = await open('/group');

    await fireEvent.press(await screen.findByText('Join with a code'));

    expect(await screen.findByLabelText('Invite code')).toBeTruthy();
    expect(router.getPathname()).toBe('/group/join');
  });
});

it('does not say "No doses" for someone not shown while medicines cannot be read', async () => {
  jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { ari: false }));
  jest.mocked(fetchMedicines).mockRejectedValueOnce(new Error('offline'));
  await open('/group');

  expect(await screen.findByLabelText('Ari, Not shown to this group')).toBeTruthy();
});

it('asks on Family which groups see your medicines, and never on Me', async () => {
  const asked = 'You are in more than one group. Choose which of them see your medicines.';
  jest.mocked(fetchGroups).mockResolvedValue([fern, oak]);
  jest.mocked(fetchMemberships).mockResolvedValue(people([rin, ari], { rin: null }, [rin]));
  await open('/today');
  expect(await screen.findByText(noDoses)).toBeTruthy();
  expect(screen.queryByText(asked)).toBeNull();

  await fireEvent.press(screen.getByRole('tab', { name: 'Family' }));

  expect(await screen.findByText(asked)).toBeTruthy();
});
