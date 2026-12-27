import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Member } from '@/features/groups/groups-api';
import { weekOf } from '@/features/today/week';
import { historyDays, streaks } from '@/features/history/history-rules';
import { type Medicine, newMedicineId } from '@/features/medicines/medicines-api';
import { undoDose } from '@/features/reminders/engine';

import { AsNeededList, asNeededToday } from '../as-needed';
import { dosesToday } from '../dose-rules';
import { type Dose, recordAsNeeded } from '../doses-api';

jest.mock('../doses-api', () => ({ recordAsNeeded: jest.fn() }));
jest.mock('@/features/reminders/engine', () => ({ undoDose: jest.fn() }));
jest.mock('@/features/reminders/events', () => ({ requestReminderSync: jest.fn() }));
jest.mock('@/features/medicines/medicines-api', () => ({ newMedicineId: jest.fn(() => 'dose-id') }));
jest.mock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));

const rin: Member = { userId: 'rin', name: 'Rin', isAdmin: true, timezone: 'UTC' };
const ari: Member = { userId: 'ari', name: 'Ari', isAdmin: false, timezone: 'UTC' };
const now = Date.parse('2026-12-10T15:00:00Z');
const HOUR = 60 * 60_000;

const relief: Medicine = {
  id: 'relief',
  groupId: 'fern',
  forUserId: 'rin',
  addedBy: 'rin',
  name: 'Pain relief',
  doseText: '1 tablet',
  notes: null,
  startDate: '2026-01-01',
  endDate: null,
  active: true,
  expiryDate: null,
  quantity: null,
  photoKey: null,
  repeatKind: 'as_needed',
  schedules: [],
};
const taken = (hoursAgo: number, over: Partial<Dose> = {}): Dose => ({
  id: `taken-${hoursAgo}`,
  medicineId: 'relief',
  userId: 'rin',
  scheduledAt: now - hoursAgo * HOUR,
  status: 'taken',
  revision: 0,
  actedBy: 'rin',
  actedAt: now - hoursAgo * HOUR,
  medicine: 'Pain relief',
  doseText: '1 tablet',
  asNeeded: true,
  ...over,
});

const show = (doses: Dose[], owner = rin) =>
  render(
    <AsNeededList
      medicines={[{ ...relief, forUserId: owner.userId }]}
      owner={owner}
      members={[rin, ari]}
      viewerId="rin"
      doses={doses}
      now={now}
      onChanged={jest.fn()}
    />,
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(newMedicineId).mockReset().mockReturnValue('dose-id');
});

it('records your own at once', async () => {
  await show([]);

  expect(screen.getByText('Not taken today')).toBeTruthy();
  await fireEvent.press(screen.getByText('Take now'));

  expect(recordAsNeeded).toHaveBeenCalledWith('dose-id', 'relief');
});

it('asks first when it was taken a short while ago', async () => {
  await show([taken(1)]);

  await fireEvent.press(screen.getByText('Take now'));

  expect(recordAsNeeded).not.toHaveBeenCalled();
  expect(screen.getByText('Pain relief was last taken at 14:00. Record another dose now?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Record dose'));
  expect(recordAsNeeded).toHaveBeenCalled();
});

it("asks first for someone else's", async () => {
  await show([], ari);

  await fireEvent.press(screen.getByText('Take now'));

  expect(screen.getByText("Record Ari's Pain relief (1 tablet) as taken now?")).toBeTruthy();
  expect(recordAsNeeded).not.toHaveBeenCalled();
});

it('says why one was refused, and keeps the id for another try', async () => {
  jest.mocked(recordAsNeeded).mockRejectedValueOnce({ code: 'PT429' });
  await show([]);

  await fireEvent.press(screen.getByText('Take now'));

  expect(screen.getByText('This was recorded a moment ago.')).toBeTruthy();
});

it('can undo a record just made', async () => {
  jest.mocked(undoDose).mockResolvedValue({ result: 'gone' });
  await show([taken(0, { revision: 3 })]);

  await fireEvent.press(screen.getByLabelText('Undo the last record of Pain relief'));

  expect(undoDose).toHaveBeenCalledWith('taken-0', 3);
  expect(screen.getByText('This can no longer be undone.')).toBeTruthy();
});

it('lists only current as-needed medicines of the member', () => {
  const all = [
    relief,
    { ...relief, id: 'stopped', active: false },
    { ...relief, id: 'later', startDate: '2027-01-01' },
    { ...relief, id: 'ended', endDate: '2026-12-09' },
    { ...relief, id: 'weekly', repeatKind: 'weekly' as const },
    { ...relief, id: 'aris', forUserId: 'ari' },
  ];

  expect(asNeededToday(all, rin, now).map((medicine) => medicine.id)).toEqual(['relief']);
});

it('leaves as-needed records out of the day, the week and the streak', () => {
  const missed = taken(2, { id: 'due', status: 'missed', asNeeded: false });
  const doses = [missed, taken(1)];

  expect(dosesToday(doses, 'rin', 'UTC', now).map((dose) => dose.id)).toEqual(['due']);
  expect(weekOf(doses, 'UTC', now).at(-1)).toMatchObject({ due: 1, taken: 0 });
  expect(streaks(historyDays([taken(1)], 'UTC'), now)).toEqual({ current: 0, best: 0 });
});

it('asks before a second one across midnight, and after a scheduled dose', async () => {
  await show([taken(1, { asNeeded: false, scheduledAt: now - 20 * HOUR })]);

  await fireEvent.press(screen.getByText('Take now'));

  expect(recordAsNeeded).not.toHaveBeenCalled();
  expect(screen.getByText('Record dose')).toBeTruthy();
});

it.each([
  ['reuses the id of a lost reply for a tap straight after', 30_000, 'first'],
  ['uses a new id once that was a while ago', 3 * 60_000, 'second'],
])('%s', async (_, later, id) => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
  jest.mocked(newMedicineId).mockReturnValueOnce('first').mockReturnValueOnce('second');
  jest.mocked(recordAsNeeded).mockRejectedValueOnce(new Error('timeout'));
  await show([]);
  await fireEvent.press(screen.getByText('Take now'));

  clock.mockReturnValue(now + later);
  await fireEvent.press(screen.getByText('Take now'));

  expect(jest.mocked(recordAsNeeded).mock.calls.at(-1)).toEqual([id, 'relief']);
  clock.mockRestore();
});
