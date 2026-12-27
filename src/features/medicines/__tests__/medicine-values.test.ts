import { describeSchedules, formatDate, formatTime, todayIn } from '../date-time';
import { emptyTime, newValues, storedValues, validateMedicine } from '../medicine-values';

const filled = () => ({
  ...newValues('ari', '2026-12-12'),
  name: ' Morning tablet ',
  doseText: '1 tablet',
  times: [{ ...emptyTime(), time: '08:00' }],
});

it('asks for a name, a dose and a time', () => {
  const values = newValues('ari', '2026-12-12');

  expect(validateMedicine(values).errors).toEqual({
    name: 'Enter the medicine name.',
    doseText: 'Enter the dose, for example 1 tablet.',
    times: { [values.times[0].key]: { time: 'Choose at least one time.' } },
  });
});

it('asks for a day when days are selected but none chosen', () => {
  const row = { ...emptyTime(), time: '08:00', everyDay: false };

  expect(validateMedicine({ ...filled(), times: [row] }).errors?.times).toEqual({
    [row.key]: { days: 'Choose at least one day.' },
  });
});

it('refuses a repeated time and an end before the start', () => {
  const rows = [
    { ...emptyTime(), time: '08:00' },
    { ...emptyTime(), time: '08:00' },
  ];

  const { errors } = validateMedicine({ ...filled(), times: rows, endDate: '2026-12-11' });

  expect(errors?.times).toEqual({ [rows[1].key]: { time: 'This time is already listed.' } });
  expect(errors?.endDate).toBe('Choose an end date on or after the start date.');
});

it('allows one day only, and days that are not kept when every day is chosen', () => {
  const rows = [
    { ...emptyTime(), time: '08:00', days: [2] },
    { ...emptyTime(), time: '20:00', everyDay: false, days: [7, 1] },
  ];

  const { input } = validateMedicine({ ...filled(), times: rows, endDate: '2026-12-12' });

  expect(input).toEqual({
    name: 'Morning tablet',
    doseText: '1 tablet',
    notes: '',
    startDate: '2026-12-12',
    endDate: '2026-12-12',
    quantity: null,
    expiryDate: null,
    repeatKind: 'weekly',
    repeatEvery: null,
    schedules: [
      { id: null, time: '08:00', days: [] },
      { id: null, time: '20:00', days: [1, 7] },
    ],
  });
});

it('keeps the schedule ids and weekday sets of a stored medicine', () => {
  const values = storedValues({
    id: 'm1',
    groupId: 'fern',
    forUserId: 'ari',
    addedBy: 'rin',
    name: 'Drops',
    doseText: '1 drop',
    notes: null,
    startDate: '2026-01-01',
    endDate: null,
    active: true,
    expiryDate: null,
    quantity: null,
    photoKey: null,
    schedules: [
      { id: 's1', time: '08:00', days: [1, 2, 3, 4, 5, 6, 7] },
      { id: 's2', time: '20:00', days: [] },
    ],
  });

  expect(validateMedicine(values).input?.schedules).toEqual([
    { id: 's1', time: '08:00', days: [1, 2, 3, 4, 5, 6, 7] },
    { id: 's2', time: '20:00', days: [] },
  ]);
});

it('uses the date where the owner is', () => {
  const lateEvening = new Date('2026-12-12T20:00:00Z');

  expect(todayIn('Asia/Kolkata', lateEvening)).toBe('2026-12-13');
  expect(todayIn('America/New_York', lateEvening)).toBe('2026-12-12');
});

it('writes dates, times and schedules as people read them', () => {
  expect(formatDate('2026-01-05')).toBe('5 Jan 2026');
  expect(formatTime('00:05', false)).toBe('12:05 AM');
  expect(formatTime('12:00', false)).toBe('12:00 PM');
  expect(formatTime('20:00', true)).toBe('20:00');
  expect(
    describeSchedules(
      [
        { time: '08:00', days: [] },
        { time: '13:00', days: [1, 4] },
        { time: '20:00', days: [] },
      ],
      false,
    ),
  ).toBe('Daily at 8:00 AM and 8:00 PM · Mon, Thu at 1:00 PM');
  expect(describeSchedules([], false)).toBe('No times set');
});

describe('quantity', () => {
  const quantityOf = (typed: string) => validateMedicine({ ...filled(), quantity: typed });

  it.each([
    ['', null],
    ['  ', null],
    ['30', 30],
    ['2.5', 2.5],
    ['2,5', 2.5],
    [' 12 ', 12],
    ['0', 0],
    ['99999', 99999],
  ])('reads "%s" as %s', (typed, expected) => {
    expect(quantityOf(typed).input?.quantity).toBe(expected);
  });

  it.each(['abc', '-1', '1.234', '100000', '1e3', '1,2,3', '2 tablets'])('refuses "%s"', (typed) => {
    expect(quantityOf(typed).errors).toEqual({ quantity: 'Enter a number such as 30 or 2.5.' });
  });

  it('shows a stored quantity without stray zeros, and none as empty', () => {
    const stored = (quantity: number | null) =>
      storedValues({
        id: 'm1', groupId: 'g', forUserId: 'ari', addedBy: 'ari', name: 'A', doseText: '1',
        notes: null, startDate: '2026-12-12', endDate: null, active: true, expiryDate: '2027-03-01',
        quantity, photoKey: null, schedules: [],
      });

    expect(stored(12.5).quantity).toBe('12.5');
    expect(stored(30).quantity).toBe('30');
    expect(stored(null).quantity).toBe('');
    expect(stored(1).expiryDate).toBe('2027-03-01');
  });
});

it('keeps one list of times for counted repeats, without days of the week', () => {
  const rows = [
    { ...emptyTime(), time: '08:00', everyDay: false, days: [] },
    { ...emptyTime(), time: '08:00' },
  ];
  const values = { ...filled(), repeatKind: 'monthly' as const, times: rows };

  expect(validateMedicine(values).errors?.times).toEqual({
    [rows[1].key]: { time: 'This time is already listed.' },
  });
  expect(validateMedicine({ ...values, times: [rows[0]] }).input).toMatchObject({
    repeatKind: 'monthly',
    repeatEvery: null,
    schedules: [{ id: null, time: '08:00', days: [] }],
  });
});

it('says how each kind repeats', () => {
  const times = [{ time: '08:00', days: [] }];

  expect(describeSchedules(times, true, { repeatKind: 'interval', repeatEvery: 2 })).toBe(
    'Every 2 days at 08:00',
  );
  expect(describeSchedules(times, true, { repeatKind: 'monthly', startDate: '2026-01-05' })).toBe(
    'Monthly on day 5 at 08:00',
  );
  expect(describeSchedules([], true, { repeatKind: 'as_needed' })).toBe('Only when needed');
});
