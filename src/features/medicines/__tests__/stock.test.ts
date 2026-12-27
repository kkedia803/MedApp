import { isDueOn } from '../repeat';
import { daysLeft, doseAmount, formatQuantity, stockLevel, stockNotes } from '../stock';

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
  ['२ गोलियां', 2],
  ['1/2 गोली', 0.5],
  ['५०० मिग्रा', 1],
  ['500 मि.ग्रा.', 1],
  ['250 मिलीग्राम', 1],
  ['२ बूंदें', 2],
  ['१.५ मिली', 1.5],
  ['100 आईयू', 1],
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

describe('counted repeats', () => {
  const times = [{ id: 's', time: '08:00', days: [] }];
  const every2 = {
    doseText: '1 tablet', schedules: times, repeatKind: 'interval' as const, repeatEvery: 2,
    startDate: '2026-12-01', endDate: null,
  };

  it('falls on the same days as the database', () => {
    const monthly = { kind: 'monthly' as const, every: 1, startDate: '2031-01-31' };
    expect(['2031-02-28', '2031-04-30', '2031-05-31', '2032-02-29'].every((d) => isDueOn(monthly, d))).toBe(true);
    expect(isDueOn(monthly, '2031-05-30')).toBe(false);
    const interval = { kind: 'interval' as const, every: 3, startDate: '2031-06-08' };
    expect(isDueOn(interval, '2031-06-11')).toBe(true);
    expect(isDueOn(interval, '2031-06-12')).toBe(false);
  });

  it('counts the days until a dose is no longer covered', () => {
    // Due on the 1st, 3rd, 5th and 7th: three tablets cover the first three.
    expect(daysLeft(3, every2, '2026-12-01')).toBe(6);
    expect(stockLevel({ ...every2, quantity: 3, active: true }, '2026-12-01')).toBe('low');
    expect(stockLevel({ ...every2, quantity: 5, active: true }, '2026-12-01')).toBe('enough');
    const monthly = { ...every2, repeatKind: 'monthly' as const, startDate: '2026-12-05' };
    expect(daysLeft(1, monthly, '2026-12-01')).toBe(35);
  });

  it('counts doses, not days, of a medicine taken when needed', () => {
    const asNeeded = { ...every2, schedules: [], repeatKind: 'as_needed' as const, active: true };
    expect(daysLeft(5, asNeeded, '2026-12-01')).toBeNull();
    expect(stockLevel({ ...asNeeded, quantity: 6 }, '2026-12-01')).toBe('enough');
    expect(stockLevel({ ...asNeeded, quantity: 5 }, '2026-12-01')).toBe('low');
    expect(stockLevel({ ...asNeeded, quantity: 0 }, '2026-12-01')).toBe('out');
  });

  it('is not low when what is left sees the course out', () => {
    const course = { ...every2, endDate: '2026-12-03', quantity: 2, active: true };
    expect(stockLevel(course, '2026-12-01')).toBe('enough');
    expect(stockLevel({ ...course, endDate: '2026-11-30' }, '2026-12-01')).toBeNull();
  });
});

describe('days left on a dose day', () => {
  const monthly = {
    doseText: '1 tablet',
    repeatKind: 'monthly' as const,
    startDate: '2030-01-10',
    schedules: [{ id: 's', time: '08:00', days: [] }],
  };

  it('does not count again a dose already taken today', () => {
    expect(daysLeft(1, monthly, '2030-01-10')).toBe(31);
    expect(daysLeft(1, { ...monthly, recorded: ['2030-01-10'] }, '2030-01-10')).toBe(59);
    expect(daysLeft(1, { ...monthly, recorded: ['2030-01-09'] }, '2030-01-10')).toBe(31);
  });
});
