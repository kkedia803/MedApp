import AsyncStorage from '@react-native-async-storage/async-storage';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Alert, BackHandler } from 'react-native';

import { fetchDoses } from '@/features/doses/doses-api';
import { fetchGroups, fetchMemberships, type Member } from '@/features/groups/groups-api';
import { syncReminders } from '@/features/reminders/engine';
import { notifyDosesChanged } from '@/features/reminders/events';

import { todayIn } from '../date-time';
import {
  addMedicine,
  fetchMedicine,
  fetchMedicines,
  type Medicine,
  setMedicineStock,
  stopMedicine,
  updateMedicine,
} from '../medicines-api';
import { PhotoError } from '../photo-error';
import { removePhoto, uploadPhoto } from '../photo-api';
import { inGroup } from '../../../../jest/people';

// The real routes, signed in as Rin, with the database and Android pickers replaced.

jest.mock('@/features/doses/live-doses', () => ({ watchDoses: () => () => {} }));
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
jest.mock('@/features/permissions/permissions-api', () => ({
  fetchCare: jest.fn(async () => ({ editors: ['ari', 'bea'], editable: ['ari', 'bea'] })),
  setCanEdit: jest.fn(),
}));
jest.mock('@/features/groups/groups-api', () => ({
  fetchGroups: jest.fn(),
  fetchMemberships: jest.fn(),
}));
jest.mock('../medicines-api', () => ({
  fetchMedicines: jest.fn(),
  fetchMedicine: jest.fn(),
  addMedicine: jest.fn(),
  updateMedicine: jest.fn(),
  setMedicineStock: jest.fn(),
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
  expiryDate: null,
  quantity: null,
  photoKey: null,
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
  jest.mocked(fetchDoses).mockReset().mockResolvedValue([]);
  jest.mocked(fetchMemberships).mockResolvedValue(inGroup('fern', [ari, rin]));
  jest.mocked(fetchMedicines).mockReset().mockResolvedValue([tablet, drops, old]);
  jest.mocked(fetchMedicine).mockReset().mockResolvedValue(tablet);
  jest.mocked(addMedicine).mockReset().mockResolvedValue();
  jest.mocked(updateMedicine).mockReset().mockResolvedValue();
  jest.mocked(stopMedicine).mockReset().mockResolvedValue();
  jest.mocked(setMedicineStock).mockReset().mockResolvedValue();
  jest.mocked(uploadPhoto).mockReset().mockResolvedValue();
  jest.mocked(removePhoto).mockReset().mockResolvedValue();
});

const open = (initialUrl: string) => renderRouter('./app', { initialUrl });
const press = (text: string) => fireEvent.press(screen.getByText(text));
/** Another member's medicines, inside their card. */
async function openTheirs() {
  const router = await open('/member/ari?groupId=fern');
  await fireEvent.press(await screen.findByRole('button', { name: "Ari's medicines" }));
  await screen.findByRole('header', { name: "Ari's medicines" });
  return router;
}
const pressLabel = (name: string) => fireEvent.press(screen.getByLabelText(name));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

/** Answers the Android date or time picker that was just opened. */
async function pick(date: Date) {
  const [options] = jest.mocked(DateTimePickerAndroid.open).mock.lastCall!;
  await act(async () => options.onValueChange!({} as never, date));
}
const at = (hours: number, minutes = 0) => new Date(2026, 0, 1, hours, minutes);

async function openAdd(query = '') {
  const router = await open('/medicines');
  await screen.findByText('Example drops');
  await act(async () => {
    jest.requireActual('expo-router').router.push(`/medicine/add${query}`);
  });
  await screen.findByLabelText('Medicine name');
  return router;
}

describe('my medicines', () => {
  it('lists yours, with who added them, and leaves out other people’s', async () => {
    await open('/medicines');

    expect(await screen.findByText('Example drops')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Your medicines' })).toBeTruthy();
    expect(screen.getByText('9:00 AM')).toBeTruthy();
    expect(screen.getByText('Added by Someone else')).toBeTruthy();
    expect(screen.queryByText('Morning tablet')).toBeNull();
    expect(screen.queryByText('Old syrup')).toBeNull();
  });

  it('shows another member’s, with short schedules and their time zone', async () => {
    await openTheirs();

    expect(await screen.findByText('Morning tablet')).toBeTruthy();
    expect(screen.getByRole('header', { name: "Ari's medicines" })).toBeTruthy();
    expect(screen.getByText('8:00 AM · Mon, Thu · 8:00 PM')).toBeTruthy();
    expect(screen.getByText('Times are in Asia/Kolkata.')).toBeTruthy();
    expect(screen.getByText('Added by Rin')).toBeTruthy();
    expect(screen.queryByText('Example drops')).toBeNull();
    expect(screen.getByRole('button', { name: "Ari's day" })).toBeTruthy();
  });

  it('keeps stopped medicines folded away, without an Edit button', async () => {
    await open('/medicines');

    await fireEvent.press(await screen.findByText('Show stopped medicines (1)'));

    expect(screen.getByText('Old syrup')).toBeTruthy();
    expect(screen.getByText('Stopped')).toBeTruthy();
    expect(screen.queryByLabelText('Edit Old syrup for Rin')).toBeNull();
  });

  it('adds for the person shown', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([drops]);
    const router = await openTheirs();

    expect(await screen.findByText('No medicines for Ari yet.')).toBeTruthy();
    expect(screen.queryByText('Example drops')).toBeNull();
    await press('Add medicine for Ari');
    expect(await screen.findByRole('radio', { name: 'For Ari' })).toBeChecked();
    expect(router.getPathname()).toBe('/medicine/add');
  });

  it('says when you have none', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([]);
    await open('/medicines');

    expect(await screen.findByText('You have no medicines yet.')).toBeTruthy();
  });

  it('shows that it is loading', async () => {
    jest.mocked(fetchMedicines).mockReturnValue(new Promise(() => {}));
    await open('/medicines');

    expect(await screen.findByText('Loading medicines…')).toBeTruthy();
  });

  it('offers a retry, not an empty state, when they cannot be read', async () => {
    jest.mocked(fetchMedicines).mockImplementationOnce(offline).mockResolvedValue([drops]);
    await open('/medicines');

    expect(await screen.findByText("Couldn't load medicines.")).toBeTruthy();
    expect(screen.queryByText('You have no medicines yet.')).toBeNull();
    await press('Try again');

    expect(await screen.findByText('Example drops')).toBeTruthy();
    expect(screen.queryByText("Couldn't load medicines.")).toBeNull();
  });
});

describe('adding a medicine', () => {
  async function fill() {
    await type('Medicine name', 'Night tablet');
    await type('Dose', '2 tablets');
    await press('Continue');
    await press('Other time');
    await pick(at(21, 30));
    await press('Continue');
  }

  it('starts with yourself, today and no time', async () => {
    await openAdd();

    expect(screen.getByRole('radio', { name: 'For Rin' })).toBeChecked();
    await type('Medicine name', 'Night tablet');
    await type('Dose', '1 tablet');
    await press('Continue');

    expect(screen.getByRole('header', { name: 'When do you take it?' })).toBeTruthy();
    for (const tile of ['Morning, 8:00 AM', 'Afternoon, 2:00 PM', 'Evening, 6:00 PM', 'Night, 9:00 PM']) {
      expect(screen.getByRole('checkbox', { name: tile })).not.toBeChecked();
    }
    expect(screen.queryByRole('radio', { name: 'Every day' })).toBeNull();
    expect(screen.getByText("Times are in Rin's time zone, UTC.")).toBeTruthy();
    await press('Other time');
    await pick(at(9));
    expect(screen.getByRole('radio', { name: 'Every day' })).toBeChecked();
    await press('Continue');

    // The end date and the expiry date.
    expect(screen.getAllByText('None')).toHaveLength(2);
    expect(screen.getByText('Everyone in Fern family will see this medicine.')).toBeTruthy();
  });

  it('adds a time with a tile, and takes it away with another tap', async () => {
    await openAdd();
    await type('Medicine name', 'Night tablet');
    await type('Dose', '1 tablet');
    await press('Continue');

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Morning, 8:00 AM' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Night, 9:00 PM' }));
    expect(screen.getByRole('checkbox', { name: 'Morning, 8:00 AM' })).toBeChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Morning, 8:00 AM' }));
    expect(screen.getByRole('checkbox', { name: 'Morning, 8:00 AM' })).not.toBeChecked();
    await press('Continue');
    await press('Save medicine');

    expect(jest.mocked(addMedicine).mock.lastCall![2].schedules).toEqual([
      { id: null, time: '21:00', days: [] },
    ]);
  });

  it('asks who it is about when adding for someone else', async () => {
    await openAdd('?memberId=ari');
    await type('Medicine name', 'Night tablet');
    await type('Dose', '1 tablet');
    await press('Continue');

    expect(screen.getByRole('header', { name: 'When does Ari take it?' })).toBeTruthy();
  });

  it('asks for what is missing, step by step', async () => {
    await openAdd();

    await press('Continue');
    expect(screen.getByText('Enter the medicine name.')).toBeTruthy();
    expect(screen.getByText('Enter the dose, for example 1 tablet.')).toBeTruthy();

    await type('Medicine name', 'Night tablet');
    await type('Dose', '1 tablet');
    await press('Continue');
    await press('Continue');

    expect(screen.getByText('Choose at least one time.')).toBeTruthy();
    expect(addMedicine).not.toHaveBeenCalled();
  });

  it('keeps what was typed when going back a step', async () => {
    await openAdd();
    await fill();

    await press('Back');
    await press('Back');

    expect(screen.getByLabelText('Medicine name').props.value).toBe('Night tablet');
  });

  it('saves the look, the food choice and a dose counted up', async () => {
    await openAdd();
    await type('Medicine name', 'Night capsule');
    await fireEvent.press(screen.getByRole('radio', { name: 'Capsule' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Coral colour' }));
    await pressLabel('Increase dose');
    await pressLabel('Increase dose');
    await press('Continue');
    await press('Other time');
    await pick(at(21));
    await fireEvent.press(screen.getByRole('radio', { name: 'After food' }));
    await press('Continue');
    await press('Save medicine');

    expect(jest.mocked(addMedicine).mock.lastCall![2]).toMatchObject({
      doseText: '2 capsules',
      shape: 'capsule',
      colour: 'coral',
      food: 'after',
    });
  });

  it('saves for another member with weekdays and dates, then goes back', async () => {
    const router = await openAdd();
    await fireEvent.press(screen.getByRole('radio', { name: 'For Ari' }));
    await type('Medicine name', 'Night tablet');
    await type('Dose', '2 tablets');
    await press('Continue');
    expect(screen.getByText("Times are in Ari's time zone, Asia/Kolkata.")).toBeTruthy();
    await press('Other time');
    await pick(at(21, 30));

    await fireEvent.press(screen.getByRole('radio', { name: 'Select days' }));
    await press('Continue');
    expect(screen.getByText('Choose at least one day.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Friday' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));

    await press('Other time');
    await pick(at(7));
    await press('Continue');

    await pressLabel('Ends, None. Change');
    expect(jest.mocked(DateTimePickerAndroid.open).mock.lastCall![0].minimumDate).toBeTruthy();
    await pick(new Date(2031, 0, 31));
    await type('Notes (optional)', 'With water');
    jest.mocked(syncReminders).mockClear();
    await press('Save medicine');
    expect(syncReminders).toHaveBeenCalled();

    expect(addMedicine).toHaveBeenCalledWith('new-id', 'ari', {
      quantity: null,
      expiryDate: null,
      repeatKind: 'weekly',
      repeatEvery: null,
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
    expect(await screen.findByText('Example drops')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
  });

  it('stays on the last step when Back is pressed while saving', async () => {
    jest.mocked(addMedicine).mockReturnValue(new Promise(() => {}));
    const back = jest.spyOn(BackHandler, 'addEventListener');
    await openAdd();
    await fill();
    await press('Save medicine');

    const onBack = back.mock.lastCall![1];
    await act(async () => {
      onBack({} as never);
    });

    expect(screen.getByText('Check the details')).toBeTruthy();
    back.mockRestore();
  });

  it('keeps the entries when saving fails, and retries as the same medicine', async () => {
    jest.mocked(addMedicine).mockImplementationOnce(offline);
    const router = await openAdd();
    await fill();

    await press('Save medicine');

    expect(await screen.findByText("Couldn't save the medicine.")).toBeTruthy();
    expect(screen.getByText('Night tablet · 2 tablets')).toBeTruthy();
    expect(screen.getByText('Daily at 9:30 PM')).toBeTruthy();
    await press('Try again');
    expect(jest.mocked(addMedicine).mock.calls.map((call) => call[0])).toEqual(['new-id', 'new-id']);
    expect(router.getPathname()).toBe('/medicines');
  });

  it.each([
    ['23503', 'Rin is no longer in your groups.'],
    ['42501', "You're no longer in that group."],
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

    await fireEvent.press(screen.getByLabelText('Close'));

    expect(alert).toHaveBeenCalledWith('Discard your changes?', undefined, expect.any(Array));
    expect(router.getPathname()).toBe('/medicine/add');
    const discard = alert.mock.calls[0][2]!.find((button) => button.text === 'Discard')!;
    await act(async () => discard.onPress!());
    expect(router.getPathname()).toBe('/medicines');
    alert.mockRestore();
  });

  it('offers a retry when the people cannot be read', async () => {
    jest.mocked(fetchMemberships).mockImplementationOnce(offline);
    await open('/medicine/add');

    expect(await screen.findByText("Couldn't load your people.")).toBeTruthy();
    await press('Try again');

    expect(await screen.findByLabelText('Medicine name')).toBeTruthy();
  });

  it('needs no group, and says that only you will see it', async () => {
    jest.mocked(fetchGroups).mockResolvedValue([]);
    jest.mocked(fetchMemberships).mockResolvedValue([]);
    await open('/medicine/add');

    expect(await screen.findByLabelText('Medicine name')).toBeTruthy();
    await type('Medicine name', 'Night tablet');
    await type('Dose', '1 tablet');
    await press('Continue');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Morning, 8:00 AM' }));
    await press('Continue');

    expect(screen.getByText('Only you will see this medicine.')).toBeTruthy();
  });
});

describe('editing a medicine', () => {
  async function openEdit() {
    const router = await openTheirs();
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
    expect(screen.queryByLabelText(/^For /)).toBeNull();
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
      quantity: null,
      expiryDate: null,
      repeatKind: 'weekly',
      repeatEvery: null,
      schedules: [{ id: 's1', time: '10:15', days: [] }],
    });
    expect(addMedicine).not.toHaveBeenCalled();
    expect(await screen.findByText('Morning tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');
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
    expect(await screen.findByText('Morning tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');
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

describe('another person', () => {
  async function openTheirMedicines() {
    const router = await open('/group');
    await fireEvent.press(await screen.findByLabelText(/^Ari, /));
    await fireEvent.press(await screen.findByRole('button', { name: "Ari's medicines" }));
    await screen.findByRole('header', { name: "Ari's medicines" });
    return router;
  }

  it('opens from Family as their day, with their medicines a handle away', async () => {
    const router = await open('/group');
    await fireEvent.press(await screen.findByLabelText(/^Ari, /));

    expect(await screen.findByText("Ari's day")).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');
    await fireEvent.press(screen.getByRole('button', { name: "Ari's medicines" }));

    expect(await screen.findByText('Morning tablet')).toBeTruthy();
    expect(screen.queryByText('Example drops')).toBeNull();
  });

  it('adds for them and comes back to their medicines with the new one', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([]);
    const router = await openTheirMedicines();
    expect(await screen.findByText('No medicines for Ari yet.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Add medicine for Ari' }));
    expect(await screen.findByRole('radio', { name: 'For Ari' })).toBeChecked();
    await type('Medicine name', 'Morning tablet');
    await type('Dose', '1 tablet');
    await press('Continue');
    await press('Other time');
    await pick(at(8));
    await press('Continue');
    jest.mocked(fetchMedicines).mockResolvedValue([tablet]);
    await press('Save medicine');

    expect(jest.mocked(addMedicine).mock.lastCall![1]).toBe('ari');
    expect(await screen.findByText('Morning tablet')).toBeTruthy();
    expect(router.getPathname()).toBe('/member/ari');
  });

  it('shows that their day is loading', async () => {
    jest.mocked(fetchDoses).mockReturnValue(new Promise(() => {}));
    await open('/member/ari?groupId=fern');
    expect(await screen.findByText("Loading today's doses…")).toBeTruthy();
  });

  it('offers a retry when their medicines cannot be read', async () => {
    jest.mocked(fetchMedicines).mockRejectedValue(new Error('offline'));
    await open('/member/ari?groupId=fern');

    expect(await screen.findByText("Couldn't load medicines.")).toBeTruthy();
    jest.mocked(fetchMedicines).mockResolvedValue([tablet]);
    await press('Try again');

    await waitFor(() => expect(screen.queryByText("Couldn't load medicines.")).toBeNull());
  });

  it('says when the member is gone', async () => {
    const router = await open('/member/kai?groupId=fern');

    await fireEvent.press(await screen.findByText('Back to Group'));

    expect(await screen.findByRole('button', { name: 'Manage group' })).toBeTruthy();
    expect(router.getPathname()).toBe('/group');
  });
});

describe('quantity and expiry', () => {
  async function openAdd() {
    const router = await open('/medicines');
    await screen.findByText('Example drops');
    await act(async () => {
      jest.requireActual('expo-router').router.push('/medicine/add');
    });
    await screen.findByLabelText('Medicine name');
    return router;
  }

  async function toLastStep() {
    await type('Medicine name', 'Night tablet');
    await type('Dose', '2 tablets');
    await press('Continue');
    await press('Other time');
    await pick(at(21, 30));
    await press('Continue');
  }

  it('saves a new medicine with its quantity and expiry', async () => {
    await openAdd();
    await toLastStep();

    await type('Quantity left (optional)', '30');
    await pressLabel('Expiry, None. Change');
    await pick(new Date(2027, 2, 1));
    await press('Save medicine');

    expect(await screen.findByText('Example drops')).toBeTruthy();
    expect(setMedicineStock).toHaveBeenCalledWith('new-id', 30, '2027-03-01', {
      quantity: true,
      expiryDate: true,
    });
    expect(jest.mocked(addMedicine).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(setMedicineStock).mock.invocationCallOrder[0],
    );
  });

  it('accepts a decimal written with a comma', async () => {
    await openAdd();
    await toLastStep();

    await type('Quantity left (optional)', '2,5');
    await press('Save medicine');

    await waitFor(() => expect(setMedicineStock).toHaveBeenCalledWith('new-id', 2.5, null, {
        quantity: true,
        expiryDate: false,
      }),
    );
  });

  it('does not touch the stock when none was entered', async () => {
    await openAdd();
    await toLastStep();
    await press('Save medicine');

    await waitFor(() => expect(addMedicine).toHaveBeenCalled());
    expect(setMedicineStock).not.toHaveBeenCalled();
  });

  it('asks for a number instead of saving something else', async () => {
    await openAdd();
    await toLastStep();

    await type('Quantity left (optional)', 'lots');
    await press('Save medicine');

    expect(await screen.findByText('Enter a number such as 30 or 2.5.')).toBeTruthy();
    expect(addMedicine).not.toHaveBeenCalled();
  });

  it('keeps the medicine, and its reminders, when only the stock could not be saved', async () => {
    jest.mocked(setMedicineStock).mockImplementationOnce(offline);
    await openAdd();
    await toLastStep();
    await type('Quantity left (optional)', '30');

    await press('Save medicine');

    expect(
      await screen.findByText(
        "Saved. Couldn't save the quantity or expiry date. Set them again by editing the medicine.",
      ),
    ).toBeTruthy();
    // The medicine exists, so there is no second Save that would add it again.
    expect(screen.queryByText('Save medicine')).toBeNull();
    expect(addMedicine).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(syncReminders).toHaveBeenCalled());
  });

  describe('editing', () => {
    const counted: Medicine = { ...tablet, quantity: 12, expiryDate: '2027-03-01' };

    async function openEdit() {
      jest.mocked(fetchMedicine).mockResolvedValue(counted);
      await openTheirs();
      await fireEvent.press(await screen.findByLabelText('Edit Morning tablet for Ari'));
      await screen.findByLabelText('Medicine name');
    }

    it('shows what is stored', async () => {
      await openEdit();

      expect(screen.getByLabelText('Quantity left (optional)').props.value).toBe('12');
      expect(screen.getByLabelText('Expiry, 1 Mar 2027. Change')).toBeTruthy();
    });

    it('does not write the quantity back when it was not changed', async () => {
      // A recorded dose may have lowered it since this form opened.
      await openEdit();
      await type('Medicine name', 'Morning tablet 2');
      await press('Save medicine');

      await waitFor(() => expect(updateMedicine).toHaveBeenCalled());
      expect(setMedicineStock).not.toHaveBeenCalled();
    });

    it('saves a changed quantity, and a cleared expiry', async () => {
      await openEdit();
      await type('Quantity left (optional)', '10');
      await press('Clear expiry date');
      await press('Save medicine');

      await waitFor(() =>
        expect(setMedicineStock).toHaveBeenCalledWith('tablet', 10, null, {
          quantity: true,
          expiryDate: true,
        }),
      );
    });

    it('writes only the expiry when only the expiry changed', async () => {
      // Another phone may have lowered the quantity since this form opened.
      await openEdit();
      await press('Clear expiry date');
      await press('Save medicine');

      await waitFor(() =>
        expect(setMedicineStock).toHaveBeenCalledWith('tablet', 12, null, {
          quantity: false,
          expiryDate: true,
        }),
      );
    });

    it('can stop counting by emptying the quantity', async () => {
      await openEdit();
      await type('Quantity left (optional)', '');
      await press('Save medicine');

      await waitFor(() =>
        expect(setMedicineStock).toHaveBeenCalledWith('tablet', null, '2027-03-01', {
          quantity: true,
          expiryDate: false,
        }),
      );
    });
  });
});

describe('the medicine list shows stock', () => {
  it('says how much is left, and what needs attention', async () => {
    // One left at one a day, and expiring tomorrow.
    jest.mocked(fetchMedicines).mockResolvedValue([
      { ...drops, quantity: 1, expiryDate: addDays(todayIn('UTC'), 1) },
    ]);
    await open('/medicines');

    expect(await screen.findByText('1 left, about 1 day')).toBeTruthy();
    expect(screen.getByText('Expires tomorrow')).toBeTruthy();
  });

  it('says nothing about stock that was never entered', async () => {
    await open('/medicines');

    await screen.findByText('Example drops');
    expect(screen.queryByText(/ left/)).toBeNull();
    expect(screen.queryByText(/Expire/)).toBeNull();
  });
});

function addDays(date: string, days: number) {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

describe('the photo', () => {
  const chosen = { canceled: false, assets: [{ uri: 'file:///camera/1.jpg', width: 3000, height: 2000 }] };

  async function openAdd() {
    await open('/medicines');
    await screen.findByText('Example drops');
    await act(async () => {
      jest.requireActual('expo-router').router.push('/medicine/add');
    });
    await screen.findByLabelText('Medicine name');
  }

  async function choose(how: 'Take a photo' | 'Choose from gallery') {
    await press('Add photo');
    await press(how);
    await screen.findByText('Change photo');
  }

  async function toLastStep() {
    await type('Medicine name', 'Night tablet');
    await type('Dose', '2 tablets');
    await press('Continue');
    await press('Other time');
    await pick(at(21, 30));
    await press('Continue');
  }

  it('is taken or chosen, shrunk, and sent only after the medicine is saved', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce(chosen as never);
    await openAdd();
    await choose('Choose from gallery');
    expect(uploadPhoto).not.toHaveBeenCalled();
    await toLastStep();

    await press('Save medicine');

    await waitFor(() => expect(uploadPhoto).toHaveBeenCalledWith('new-id', 'file:///prepared.jpg'));
    expect(jest.mocked(addMedicine).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(uploadPhoto).mock.invocationCallOrder[0],
    );
  });

  it('uses the camera when asked, after the permission', async () => {
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValueOnce(chosen as never);
    await openAdd();
    await choose('Take a photo');

    expect(ImagePicker.requestCameraPermissionsAsync).toHaveBeenCalled();
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
  });

  it('explains a refused camera, and offers the gallery instead', async () => {
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    await openAdd();

    await press('Add photo');
    await press('Take a photo');

    expect(await screen.findByText(/MedApp can't use the camera/)).toBeTruthy();
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    expect(screen.getByText('Add photo')).toBeTruthy();
  });

  it('changes nothing when the picker is closed without a photo', async () => {
    await openAdd();

    await press('Add photo');
    await press('Choose from gallery');

    await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled());
    expect(screen.getByText('Add photo')).toBeTruthy();
    expect(screen.queryByText('Remove photo')).toBeNull();
  });

  it('can be removed again before saving, so nothing is sent', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce(chosen as never);
    await openAdd();
    await choose('Choose from gallery');
    await press('Remove photo');
    await toLastStep();

    await press('Save medicine');

    await waitFor(() => expect(addMedicine).toHaveBeenCalled());
    expect(uploadPhoto).not.toHaveBeenCalled();
    expect(removePhoto).not.toHaveBeenCalled();
  });

  it('keeps the medicine when the photo cannot be saved, and says so', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce(chosen as never);
    jest.mocked(uploadPhoto).mockRejectedValueOnce(new PhotoError('not-configured'));
    const router = await open('/medicines');
    await screen.findByText('Example drops');
    await act(async () => {
      jest.requireActual('expo-router').router.push('/medicine/add');
    });
    await screen.findByLabelText('Medicine name');
    await choose('Choose from gallery');
    await toLastStep();

    await press('Save medicine');

    expect(
      await screen.findByText(
        "Saved. Photos aren't set up yet. Add the photo again by editing the medicine.",
      ),
    ).toBeTruthy();
    expect(addMedicine).toHaveBeenCalledTimes(1);
    // Done, not a second Save that would add it again.
    expect(screen.queryByText('Save medicine')).toBeNull();
    await press('Done');
    expect(await screen.findByText('Example drops')).toBeTruthy();
    expect(router.getPathname()).toBe('/medicines');
  });

  it('is removed from a medicine that has one, when saved', async () => {
    jest.mocked(fetchMedicine).mockResolvedValue({ ...tablet, photoKey: 'medicines/tablet/k.jpg' });
    await openTheirs();
    await fireEvent.press(await screen.findByLabelText('Edit Morning tablet for Ari'));
    await screen.findByLabelText('Medicine name');

    await press('Remove photo');
    await press('Save medicine');

    await waitFor(() => expect(removePhoto).toHaveBeenCalledWith('tablet'));
    expect(updateMedicine).toHaveBeenCalled();
  });

  it('says so, and not that the photo can be added again, when removing it fails', async () => {
    jest.mocked(fetchMedicine).mockResolvedValue({ ...tablet, photoKey: 'medicines/tablet/k.jpg' });
    jest.mocked(removePhoto).mockRejectedValueOnce(new PhotoError('offline'));
    await openTheirs();
    await fireEvent.press(await screen.findByLabelText('Edit Morning tablet for Ari'));
    await screen.findByLabelText('Medicine name');

    await press('Remove photo');
    await press('Save medicine');

    expect(
      await screen.findByText(
        "Saved. Couldn't remove the photo, so people in your group can still see it. Try again by editing the medicine.",
      ),
    ).toBeTruthy();
  });
});

describe('other ways to repeat', () => {
  it('adds a medicine taken every 3 days, from a first day', async () => {
    await openAdd();
    await type('Medicine name', 'Weekly injection');
    await type('Dose', '1 pen');
    await press('Continue');
    await fireEvent.press(screen.getByRole('radio', { name: 'Every few days' }));
    await pressLabel('More days between doses');
    expect(screen.getByText('Every 3 days')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Select days' })).toBeNull();
    expect(screen.getByLabelText(/^First day, /)).toBeTruthy();
    await press('Other time');
    await pick(at(9));
    await press('Continue');
    expect(screen.getByText('Every 3 days at 9:00 AM')).toBeTruthy();
    await press('Save medicine');

    expect(jest.mocked(addMedicine).mock.lastCall![2]).toMatchObject({
      repeatKind: 'interval',
      repeatEvery: 3,
      schedules: [{ id: null, time: '09:00', days: [] }],
    });
  });

  it('adds a medicine taken only when needed, without asking for a time', async () => {
    await openAdd();
    await type('Medicine name', 'Pain relief');
    await type('Dose', '1 tablet');
    await press('Continue');
    await fireEvent.press(screen.getByRole('radio', { name: 'Only when needed' }));
    expect(screen.queryByText('Add time')).toBeNull();
    await press('Continue');
    await press('Save medicine');

    expect(jest.mocked(addMedicine).mock.lastCall![2]).toMatchObject({
      repeatKind: 'as_needed',
      repeatEvery: null,
      schedules: [],
    });
  });
});

describe('what the second review found', () => {
  it('marks whose medicines are running low, on Family', async () => {
    jest.mocked(fetchMedicines).mockResolvedValue([{ ...tablet, quantity: 1 }]);

    await renderRouter('./app', { initialUrl: '/group' });

    expect(await screen.findByLabelText('Ari, No doses today · check medicines')).toBeTruthy();
  });

  it('says when Today cannot load the medicines, and loads them on a retry', async () => {
    jest.mocked(fetchMedicines).mockRejectedValue(new Error('offline'));
    await renderRouter('./app', { initialUrl: '/today' });
    expect(await screen.findByText("Couldn't load medicines.")).toBeTruthy();

    jest.mocked(fetchMedicines).mockResolvedValue([
      { ...tablet, forUserId: 'rin', name: 'Pain relief', repeatKind: 'as_needed', schedules: [] },
    ]);
    await fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText('Take now')).toBeTruthy();
  });

  it('reloads the medicines on Today when the doses are loaded again', async () => {
    await renderRouter('./app', { initialUrl: '/today' });
    await waitFor(() => expect(fetchMedicines).toHaveBeenCalled());
    const before = jest.mocked(fetchMedicines).mock.calls.length;

    await act(async () => {
      jest.advanceTimersByTime(1_000);
      notifyDosesChanged();
    });

    await waitFor(() => expect(jest.mocked(fetchMedicines).mock.calls.length).toBeGreaterThan(before));
  });
});
