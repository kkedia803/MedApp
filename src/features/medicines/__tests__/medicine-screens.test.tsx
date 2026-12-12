import AsyncStorage from '@react-native-async-storage/async-storage';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import { fetchGroups, fetchMembers, type Member } from '@/features/groups/groups-api';
import { syncReminders } from '@/features/reminders/engine';

import { todayIn } from '../date-time';
import {
  addMedicine,
  fetchMedicine,
  fetchMedicines,
  type Medicine,
  stopMedicine,
  updateMedicine,
} from '../medicines-api';

// The real routes, signed in as Rin, with the database and Android pickers replaced.

jest.mock('@/features/doses/live-doses', () => ({ watchGroupDoses: () => () => {} }));
jest.mock('@/features/reminders/engine', () => ({
  clearReminders: jest.fn(async () => {}),
  handleResponse: jest.fn(async () => {}),
  syncReminders: jest.fn(async () => null),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-localization', () => ({
  getCalendars: () => [{ timeZone: 'UTC', uses24hourClock: false }],
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('@/features/auth/auth-provider', () => {
  const auth = {
    status: 'ready',
    profile: { id: 'rin', display_name: 'Rin', phone: null, timezone: 'UTC' },
    signOut: jest.fn(),
  };
  return { AuthProvider: ({ children }: { children: ReactNode }) => children, useAuth: () => auth };
});
jest.mock('@/features/doses/doses-api', () => ({ fetchDoses: jest.fn(async () => []) }));
jest.mock('@/features/history/history-api', () => ({ fetchHistory: jest.fn(async () => []) }));
jest.mock('@/features/groups/groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMembers: jest.fn(),
}));
jest.mock('../medicines-api', () => ({
  fetchMedicines: jest.fn(),
  fetchMedicine: jest.fn(),
  addMedicine: jest.fn(),
  updateMedicine: jest.fn(),
  stopMedicine: jest.fn(),
  newMedicineId: () => 'new-id',
}));

const fern = { id: 'fern', name: 'Fern family' };
const rin: Member = { userId: 'rin', name: 'Rin', isAdmin: true, timezone: 'UTC' };
const ari: Member = { userId: 'ari', name: 'Ari', isAdmin: false, timezone: 'Asia/Kolkata' };

const tablet: Medicine = {
  id: 'tablet',
  groupId: 'fern',
  forUserId: 'ari',
  addedBy: 'rin',
  name: 'Morning tablet',
  doseText: '1 tablet',
  notes: null,
  startDate: '2026-01-01',
  endDate: null,
  active: true,
  schedules: [
    { id: 's1', time: '08:00', days: [] },
    { id: 's2', time: '20:00', days: [1, 4] },
  ],
};
const drops: Medicine = {
  ...tablet,
  id: 'drops',
  forUserId: 'rin',
  addedBy: 'someone-who-left',
  name: 'Example drops',
  doseText: '1 drop',
  schedules: [{ id: 's3', time: '09:00', days: [] }],
};
const old: Medicine = { ...drops, id: 'old', name: 'Old syrup', addedBy: null, active: false };

const offline = () => Promise.reject(new Error('offline'));
const refused = (code: string) => Promise.reject(Object.assign(new Error('refused'), { code }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(fetchGroups).mockResolvedValue([fern]);
  jest.mocked(fetchMembers).mockResolvedValue([ari, rin]);
  jest.mocked(fetchMedicines).mockReset().mockResolvedValue([tablet, drops, old]);
  jest.mocked(fetchMedicine).mockReset().mockResolvedValue(tablet);
  jest.mocked(addMedicine).mockReset().mockResolvedValue();
  jest.mocked(updateMedicine).mockReset().mockResolvedValue();
  jest.mocked(stopMedicine).mockReset().mockResolvedValue();
});

const open = (initialUrl: string) => renderRouter('./app', { initialUrl });
const press = (text: string) => fireEvent.press(screen.getByText(text));
const pressLabel = (name: string) => fireEvent.press(screen.getByLabelText(name));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

/** Answers the Android date or time picker that was just opened. */
async function pick(date: Date) {
  const [options] = jest.mocked(DateTimePickerAndroid.open).mock.lastCall!;
  await act(async () => options.onValueChange!({} as never, date));
}
const at = (hours: number, minutes = 0) => new Date(2026, 0, 1, hours, minutes);

describe('medicines tab', () => {
  it('lists medicines by member, you first, with schedule and who added them', async () => {
    await open('/medicines');

    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual([
      'Medicines',
      'Rin · You',
      'Ari',
    ]);
    expect(screen.getByText('For Ari · Daily at 8:00 AM · Mon, Thu at 8:00 PM')).toBeTruthy();
    expect(screen.getByText('Times are in Asia/Kolkata.')).toBeTruthy();
    expect(screen.getByText('Added by Rin')).toBeTruthy();
    expect(screen.getByText('Added by a former member')).toBeTruthy();
    expect(screen.queryByText('Old syrup · 1 drop')).toBeNull();
  });

  it('keeps stopped medicines folded away, without an Edit button', async () => {
    await open('/medicines');

    await fireEvent.press(await screen.findByText('Show stopped medicines (1)'));

    expect(screen.getByText('Old syrup · 1 drop')).toBeTruthy();
    expect(screen.getByText('Stopped')).toBeTruthy();
    expect(screen.queryByLabelText('Edit Old syrup for Rin')).toBeNull();
  });

  it('filters by member and adds for the one chosen', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([drops]);
    const router = await open('/medicines');
    await screen.findByText('Example drops · 1 drop');

    await pressLabel('Member, Everyone. Change');
    await fireEvent.press(screen.getByRole('radio', { name: 'Ari' }));

    expect(screen.getByText('No medicines for Ari yet.')).toBeTruthy();
    expect(screen.queryByText('Example drops · 1 drop')).toBeNull();
    await press('Add medicine');
    expect(await screen.findByLabelText('For, Ari. Change')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicine/add');
  });

  it('says when the group has none', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([]);
    await open('/medicines');

    expect(await screen.findByText('No medicines in this group yet.')).toBeTruthy();
  });

  it('shows that it is loading', async () => {
    jest.mocked(fetchMedicines).mockReturnValue(new Promise(() => {}));
    await open('/medicines');

    expect(await screen.findByText('Loading medicines…')).toBeTruthy();
  });

  it('offers a retry, not an empty state, when they cannot be read', async () => {
    jest.mocked(fetchMedicines).mockImplementationOnce(offline).mockResolvedValue([tablet]);
    await open('/medicines');

    expect(await screen.findByText("Couldn't load medicines.")).toBeTruthy();
    expect(screen.queryByText('No medicines in this group yet.')).toBeNull();
    await press('Try again');

    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(screen.queryByText("Couldn't load medicines.")).toBeNull();
  });
});

describe('adding a medicine', () => {
  async function openAdd(query = '') {
    const router = await open('/medicines');
    await screen.findByText('Morning tablet · 1 tablet');
    await act(async () => {
      jest.requireActual('expo-router').router.push(`/medicine/add${query}`);
    });
    await screen.findByLabelText('Medicine name');
    return router;
  }

  async function fill() {
    await type('Medicine name', 'Night tablet');
    await type('Dose', '2 tablets');
    await pressLabel('Time, not chosen. Change');
    await pick(at(21, 30));
  }

  it('starts with yourself, today, every day and no time', async () => {
    await openAdd();

    expect(screen.getByLabelText('For, Rin. Change')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Every day' })).toBeChecked();
    expect(screen.getByText('Choose time')).toBeTruthy();
    expect(screen.getByText('None')).toBeTruthy();
    expect(screen.getByText("Times are in Rin's time zone, UTC.")).toBeTruthy();
    expect(screen.getByText('Everyone in Fern family can see this medicine.')).toBeTruthy();
  });

  it('asks for what is missing', async () => {
    await openAdd();

    await press('Save medicine');

    expect(screen.getByText('Enter the medicine name.')).toBeTruthy();
    expect(screen.getByText('Enter the dose, for example 1 tablet.')).toBeTruthy();
    expect(screen.getByText('Choose at least one time.')).toBeTruthy();
    expect(addMedicine).not.toHaveBeenCalled();
  });

  it('saves for another member with weekdays and dates, then goes back', async () => {
    const router = await openAdd();
    await pressLabel('For, Rin. Change');
    await fireEvent.press(screen.getByRole('radio', { name: 'Ari' }));
    expect(screen.getByText("Times are in Ari's time zone, Asia/Kolkata.")).toBeTruthy();
    await fill();

    await fireEvent.press(screen.getByRole('radio', { name: 'Select days' }));
    await press('Save medicine');
    expect(screen.getByText('Choose at least one day.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Friday' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));

    await press('Add time');
    await pressLabel('Time 2, not chosen. Change');
    await pick(at(7));

    await pressLabel('Ends, None. Change');
    expect(jest.mocked(DateTimePickerAndroid.open).mock.lastCall![0].minimumDate).toBeTruthy();
    await pick(new Date(2031, 0, 31));
    await type('Notes (optional)', 'With water');
    jest.mocked(syncReminders).mockClear();
    await press('Save medicine');
    expect(syncReminders).toHaveBeenCalled();

    expect(addMedicine).toHaveBeenCalledWith('new-id', 'fern', 'ari', {
      name: 'Night tablet',
      doseText: '2 tablets',
      notes: 'With water',
      startDate: todayIn('Asia/Kolkata'),
      endDate: '2031-01-31',
      schedules: [
        { id: null, time: '21:30', days: [1, 5] },
        { id: null, time: '07:00', days: [] },
      ],
    });
    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
  });

  it('keeps the entries when saving fails, and retries as the same medicine', async () => {
    jest.mocked(addMedicine).mockImplementationOnce(offline);
    const router = await openAdd();
    await fill();

    await press('Save medicine');

    expect(await screen.findByText("Couldn't save the medicine.")).toBeTruthy();
    expect(screen.getByLabelText('Medicine name').props.value).toBe('Night tablet');
    expect(screen.getByText('9:30 PM')).toBeTruthy();
    await press('Try again');
    expect(jest.mocked(addMedicine).mock.calls.map((call) => call[0])).toEqual(['new-id', 'new-id']);
    expect(router.getPathname()).toBe('/medicines');
  });

  it.each([
    ['23503', 'Rin is no longer in this group.'],
    ['42501', "You're no longer a member of this group."],
    ['PT409', 'This medicine may already be saved. Close and check Medicines.'],
  ])('explains a refusal (%s)', async (code, message) => {
    jest.mocked(addMedicine).mockImplementation(() => refused(code));
    await openAdd();
    await fill();

    await press('Save medicine');

    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('asks before discarding what was typed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const router = await openAdd();
    await type('Medicine name', 'Night tablet');

    await press('Close');

    expect(alert).toHaveBeenCalledWith('Discard your changes?', undefined, expect.any(Array));
    expect(router.getPathname()).toBe('/medicine/add');
    const discard = alert.mock.calls[0][2]!.find((button) => button.text === 'Discard')!;
    await act(async () => discard.onPress!());
    expect(router.getPathname()).toBe('/medicines');
    alert.mockRestore();
  });

  it('offers a retry when the members cannot be read', async () => {
    jest.mocked(fetchMembers).mockImplementationOnce(offline);
    await open('/medicine/add?groupId=fern');

    expect(await screen.findByText("Couldn't load the group's members.")).toBeTruthy();
    await press('Try again');

    expect(await screen.findByLabelText('Medicine name')).toBeTruthy();
  });

  it('does not move to another group when its own is gone', async () => {
    await open('/medicine/add?groupId=oak');

    expect(await screen.findByText('Create or join a group to add medicines.')).toBeTruthy();
    expect(screen.queryByLabelText('Medicine name')).toBeNull();
  });
});

describe('editing a medicine', () => {
  async function openEdit() {
    const router = await open('/medicines');
    await fireEvent.press(await screen.findByLabelText('Edit Morning tablet for Ari'));
    await screen.findByLabelText('Medicine name');
    return router;
  }

  it('shows what is stored, and who it is for cannot be changed', async () => {
    await openEdit();

    expect(fetchMedicine).toHaveBeenCalledWith('tablet');
    expect(screen.getByLabelText('Medicine name').props.value).toBe('Morning tablet');
    expect(screen.getByLabelText('Time 1, 8:00 AM. Change')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Select days, time 2' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Thursday, time 2' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Friday, time 2' })).not.toBeChecked();
    // One "For Ari" on the form, and no picker.
    expect(screen.getByText('For Ari')).toBeTruthy();
    expect(screen.queryByLabelText(/^For, /)).toBeNull();
  });

  it('sends a changed time with its schedule id, and leaves out a removed one', async () => {
    const router = await openEdit();

    await pressLabel('Time 1, 8:00 AM. Change');
    await pick(at(10, 15));
    await pressLabel('Remove time 2');
    await press('Save medicine');

    expect(updateMedicine).toHaveBeenCalledWith('tablet', {
      name: 'Morning tablet',
      doseText: '1 tablet',
      notes: '',
      startDate: '2026-01-01',
      endDate: null,
      schedules: [{ id: 's1', time: '10:15', days: [] }],
    });
    expect(addMedicine).not.toHaveBeenCalled();
    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
  });

  it('keeps the edits when saving fails', async () => {
    jest.mocked(updateMedicine).mockImplementation(offline);
    await openEdit();
    await type('Dose', '2 tablets');

    await press('Save medicine');

    expect(await screen.findByText("Couldn't save changes.")).toBeTruthy();
    expect(screen.getByLabelText('Dose').props.value).toBe('2 tablets');
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  it('confirms before stopping', async () => {
    const router = await openEdit();

    await press('Stop medicine');
    expect(screen.getByText(/^Stop future reminders for Morning tablet\?/)).toBeTruthy();
    await press('Keep medicine');
    expect(stopMedicine).not.toHaveBeenCalled();

    await press('Stop medicine');
    jest.mocked(syncReminders).mockClear();
    await press('Stop medicine');

    expect(stopMedicine).toHaveBeenCalledWith('tablet');
    expect(syncReminders).toHaveBeenCalled();
    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
  });

  it('stays open when stopping fails', async () => {
    jest.mocked(stopMedicine).mockImplementation(offline);
    const router = await openEdit();

    await press('Stop medicine');
    await press('Stop medicine');

    expect(await screen.findByText("Couldn't stop the medicine. Try again.")).toBeTruthy();
    expect(router.getPathname()).toBe('/medicine/tablet/edit');
  });

  it.each([
    [null, 'This medicine is no longer available.'],
    [{ ...tablet, active: false }, 'This medicine has been stopped.'],
  ])('shows no form for %#', async (stored, message) => {
    jest.mocked(fetchMedicine).mockResolvedValue(stored);
    await open('/medicine/tablet/edit');

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByLabelText('Medicine name')).toBeNull();
    expect(screen.getByText('Back to medicines')).toBeTruthy();
  });

  it('offers a retry when the medicine cannot be read', async () => {
    jest.mocked(fetchMedicine).mockImplementationOnce(offline);
    await open('/medicine/tablet/edit');

    expect(await screen.findByText("Couldn't load this medicine.")).toBeTruthy();
    await press('Try again');

    expect(await screen.findByLabelText('Medicine name')).toBeTruthy();
  });
});

describe('member detail', () => {
  async function openMember() {
    const router = await open('/group');
    await fireEvent.press(await screen.findByLabelText('View Ari'));
    await screen.findByText('Add medicine for Ari');
    return router;
  }

  it("opens from the Group tab with that member's medicines only", async () => {
    const router = await openMember();

    expect(router.getPathname()).toBe('/member/ari');
    expect(screen.getByRole('header', { name: 'Ari' })).toBeTruthy();
    expect(screen.getByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(screen.getByText('Added by Rin')).toBeTruthy();
    expect(screen.queryByText('Example drops · 1 drop')).toBeNull();
  });

  it('adds for that member and comes back with the new medicine', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([]);
    const router = await openMember();
    expect(screen.getByText('No medicines for Ari yet.')).toBeTruthy();

    await press('Add medicine for Ari');
    expect(await screen.findByLabelText('For, Ari. Change')).toBeTruthy();
    await type('Medicine name', 'Morning tablet');
    await type('Dose', '1 tablet');
    await pressLabel('Time, not chosen. Change');
    await pick(at(8));
    jest.mocked(fetchMedicines).mockResolvedValue([tablet]);
    await press('Save medicine');

    expect(jest.mocked(addMedicine).mock.lastCall![2]).toBe('ari');
    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');
  });

  it('shows that it is loading', async () => {
    jest.mocked(fetchMedicines).mockReturnValueOnce(new Promise(() => {}));
    await open('/member/ari?groupId=fern');
    expect(await screen.findByText('Loading member details…')).toBeTruthy();
  });

  it('offers a retry when the member cannot be read', async () => {
    jest.mocked(fetchMedicines).mockImplementationOnce(offline);
    await open('/member/ari?groupId=fern');

    expect(await screen.findByText("Couldn't load this member.")).toBeTruthy();
    await press('Try again');

    expect(await screen.findByText('Morning tablet · 1 tablet')).toBeTruthy();
  });

  it('says when the member is gone', async () => {
    const router = await open('/member/kai?groupId=fern');

    await fireEvent.press(await screen.findByText('Back to Group'));

    expect(await screen.findByText('Members')).toBeTruthy();
    expect(router.getPathname()).toBe('/group');
  });
});
