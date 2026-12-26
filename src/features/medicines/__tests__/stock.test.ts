import { daysLeft, doseAmount, formatQuantity, stockNotes } from '../stock';

// The same cases as supabase/tests/14_stock_and_photo.test.sql: the app and the database
// must agree on how much a dose takes out.
it.each([
  ['1 tablet', 1],
  ['2 tablets', 2],
  ['5 drops', 5],
  ['2.5 ml', 2.5],
  ['1/2 tablet', 0.5],
  ['3/4', 0.75],
  ['10 units', 10],
  ['2tablets', 2],
  ['500 mg', 1],
  ['0.5 g', 1],
  ['250mg', 1],
  ['100 IU', 1],
  ['one tablet', 1],
  ['a spoon', 1],
  ['0 tablets', 1],
  ['', 1],
  ['1.5', 1.5],
  ['60000 IU', 1],
  ['12345/2', 1],
  ['2.555 ml', 1],
])('a dose of "%s" takes %s', (text, amount) => {
  expect(doseAmount(text)).toBe(amount);
});

it('writes quantities without stray zeros or digits', () => {
  expect(formatQuantity(30)).toBe('30');
  expect(formatQuantity(2.5)).toBe('2.5');
  expect(formatQuantity(1.2999999999999998)).toBe('1.3');
});

const daily = [{ id: 's', time: '08:00', days: [] as number[] }];
const medicine = (over: Partial<Parameters<typeof stockNotes>[0]> = {}) => ({
  quantity: null,
  expiryDate: null,
  doseText: '1 tablet',
  schedules: daily,
  active: true,
  ...over,
});

describe('stockNotes', () => {
  it('says nothing when neither is set', () => {
    expect(stockNotes(medicine(), '2026-12-15')).toEqual([]);
  });

  it('shows the quantity plainly while there is plenty', () => {
    expect(stockNotes(medicine({ quantity: 30 }), '2026-12-15')).toEqual([
      { text: '30 left', tone: 'normal' },
    ]);
  });

  it('warns when about a week is left, and louder at three days', () => {
    expect(stockNotes(medicine({ quantity: 7 }), '2026-12-15')[0]).toEqual({
      text: '7 left, about 7 days',
      tone: 'warn',
    });
    expect(stockNotes(medicine({ quantity: 3 }), '2026-12-15')[0]).toEqual({
      text: '3 left, about 3 days',
      tone: 'bad',
    });
    expect(stockNotes(medicine({ quantity: 1 }), '2026-12-15')[0].text).toBe('1 left, about 1 day');
  });

  it('counts the dose size and the number of times a day', () => {
    const twiceDaily = [...daily, { id: 't', time: '20:00', days: [] }];
    // 2 tablets, twice a day: 4 a day.
    expect(
      stockNotes(medicine({ quantity: 20, doseText: '2 tablets', schedules: twiceDaily }), '2026-12-15')[0]
        .text,
    ).toBe('20 left, about 5 days');
  });

  it('counts only the chosen days of the week', () => {
    const mondays = [{ id: 's', time: '08:00', days: [1] }];
    // One a week: 14 left lasts 14 weeks, well beyond the warning.
    expect(stockNotes(medicine({ quantity: 14, schedules: mondays }), '2026-12-15')[0]).toEqual({
      text: '14 left',
      tone: 'normal',
    });
  });

  it('says none left, and gives no estimate for a stopped medicine', () => {
    expect(stockNotes(medicine({ quantity: 0 }), '2026-12-15')).toEqual([
      { text: 'None left', tone: 'bad' },
    ]);
    expect(stockNotes(medicine({ quantity: 2, active: false }), '2026-12-15')[0].text).toBe('2 left');
  });

  it('says when it expires, soon, today, or has', () => {
    const at = (expiryDate: string) => stockNotes(medicine({ expiryDate }), '2026-12-15')[0];

    expect(at('2026-12-14')).toEqual({ text: expect.stringMatching(/^Expired /), tone: 'bad' });
    expect(at('2026-12-15')).toEqual({ text: 'Expires today', tone: 'bad' });
    expect(at('2026-12-16')).toEqual({ text: 'Expires tomorrow', tone: 'warn' });
    expect(at('2027-01-14')).toEqual({ text: 'Expires in 30 days', tone: 'warn' });
    expect(at('2027-01-15')).toEqual({ text: expect.stringMatching(/^Expires /), tone: 'normal' });
  });

  it('gives both lines when both are set', () => {
    expect(stockNotes(medicine({ quantity: 12, expiryDate: '2030-01-01' }), '2026-12-15')).toHaveLength(2);
  });
});

describe('days left', () => {
  const at = (time: string, days: number[] = []) => ({ id: time + days.join(), time, days });

  it('does not lose a day to floating-point sums', () => {
    const schedules = [at('08:00'), at('14:00'), at('20:00')];
    expect(daysLeft(0.3, { doseText: '0.1 ml', schedules })).toBe(1);
  });

  it('counts a time on a day once, however many schedules list it', () => {
    const schedules = [at('08:00'), at('08:00', [1, 2, 3, 4, 5])];
    // 7 doses a week, not 12: 14 tablets last 14 days.
    expect(daysLeft(14, { doseText: '1 tablet', schedules })).toBe(14);
  });

  it('treats 08:00 and 08:00:00 as the same time', () => {
    const schedules = [at('08:00'), at('08:00:00')];
    expect(daysLeft(7, { doseText: '1 tablet', schedules })).toBe(7);
  });

  it('has no answer without a schedule', () => {
    expect(daysLeft(7, { doseText: '1 tablet', schedules: [] })).toBeNull();
  });
});
