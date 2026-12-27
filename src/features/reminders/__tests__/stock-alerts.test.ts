import type { Medicine } from '@/features/medicines/medicines-api';

import { planStockAlerts, type Said, withoutUnfired } from '../stock-alerts';

const at = (day: number, hour = 12) => new Date(2030, 0, day, hour).getTime();
const now = at(1);

const tablet: Medicine = {
  id: 'tablet',
  groupId: 'fern',
  forUserId: 'rin',
  addedBy: 'rin',
  name: 'Morning tablet',
  doseText: '1 tablet',
  notes: null,
  startDate: '2029-01-01',
  endDate: null,
  active: true,
  expiryDate: null,
  quantity: 30,
  photoKey: null,
  schedules: [{ id: 's', time: '08:00', days: [] }],
};

const plan = (
  medicines: Medicine[],
  said: Record<string, Said> = {},
  when = now,
  scheduled: string[] = [],
) => planStockAlerts({ now: when, medicines, said, scheduled });

describe('low stock', () => {
  it('says nothing while there is plenty, or when nothing is counted', () => {
    expect(plan([tablet, { ...tablet, id: 'other', quantity: null }]).show).toEqual([]);
  });

  it('says it once, and again only when none is left', () => {
    const low = plan([{ ...tablet, quantity: 7 }]);
    expect(low.show).toEqual(['low']);
    const later = plan([{ ...tablet, quantity: 5 }], low.said);
    expect(later.show).toEqual([]);
    const out = plan([{ ...tablet, quantity: 0 }], later.said);
    expect(out.show).toEqual(['low']);
    expect(plan([{ ...tablet, quantity: 0 }], out.said).show).toEqual([]);
  });

  it('is not repeated by undoing a dose and taking it again', () => {
    const low = plan([{ ...tablet, quantity: 7 }]);
    const undone = plan([{ ...tablet, quantity: 8 }], low.said);
    expect(plan([{ ...tablet, quantity: 7 }], undone.said).show).toEqual([]);
  });

  it('is said again after a refill runs down', () => {
    const low = plan([{ ...tablet, quantity: 7 }]);
    const refilled = plan([{ ...tablet, quantity: 37 }], low.said);
    expect(plan([{ ...tablet, quantity: 6 }], refilled.said).show).toEqual(['low']);
  });

  it('is one alert however many medicines are low', () => {
    expect(
      plan([
        { ...tablet, quantity: 2 },
        { ...tablet, id: 'other', quantity: 0 },
      ]).show,
    ).toEqual(['low']);
  });
});

describe('expiry', () => {
  // Marks: 1 January (30 days before), 24 January, 31 January.
  const expiring = { ...tablet, expiryDate: '2030-01-31' };

  it('waits at 10:00 for each mark still to come', () => {
    const result = plan([expiring], {}, at(1, 8));

    expect(result.show).toEqual([]);
    expect(result.schedule).toEqual([
      { identifier: 'stock-expiry-2030-01-01', fireAt: at(1, 10) },
      { identifier: 'stock-expiry-2030-01-24', fireAt: at(24, 10) },
      { identifier: 'stock-expiry-2030-01-31', fireAt: at(31, 10) },
    ]);
  });

  it('counts a mark it scheduled as delivered once its time has passed', () => {
    const first = plan([expiring], {}, at(1, 8));

    expect(plan([expiring], first.said, at(2)).show).toEqual([]);
    expect(plan([expiring], first.said, at(25)).show).toEqual([]);
  });

  it('says at once, and once only, what has already gone by', () => {
    const first = plan([expiring], {}, at(25));
    expect(first.show).toEqual(['expiry']);
    expect(plan([expiring], first.said, at(26)).show).toEqual([]);
    expect(plan([{ ...tablet, expiryDate: '2029-12-01' }]).show).toEqual(['expiry']);
  });

  it('starts over when the date changes, and cancels what is no longer wanted', () => {
    const first = plan([expiring], {}, at(2));
    const moved = plan([{ ...tablet, expiryDate: '2030-06-30' }], first.said, at(2), [
      'stock-expiry-2030-01-24',
      'dose-one',
    ]);

    expect(moved.cancel).toEqual(['stock-expiry-2030-01-24']);
    expect(moved.schedule.map((each) => each.identifier)[0]).toBe('stock-expiry-2030-05-31');
  });

  it('drops a stopped medicine', () => {
    const result = plan([{ ...expiring, active: false }], {}, now, ['stock-expiry-2030-01-24']);

    expect(result.schedule).toEqual([]);
    expect(result.cancel).toEqual(['stock-expiry-2030-01-24']);
  });

  it('plans a cancelled alert again', () => {
    const first = plan([expiring], {}, at(2));
    const cancelled = withoutUnfired(first.said, at(2));

    // Its time went by while alerts were off: now it is said.
    expect(plan([expiring], cancelled, at(25)).show).toEqual(['expiry']);
    expect(plan([expiring], first.said, at(25)).show).toEqual([]);
  });
});

describe('alarms and courses', () => {
  const expiring = { ...tablet, expiryDate: '2030-01-31' };

  it('keeps an alarm that is due and not yet delivered', () => {
    const first = plan([expiring], {}, at(1, 8));
    const late = plan([expiring], first.said, new Date(2030, 0, 24, 10, 3).getTime(), [
      'stock-expiry-2030-01-24',
    ]);

    expect(late.cancel).toEqual([]);
    expect(late.show).toEqual([]);
  });

  it('says nothing about a medicine whose course ends before it expires', () => {
    const result = plan([{ ...expiring, endDate: '2030-01-05' }]);

    expect(result.show).toEqual([]);
    expect(result.schedule).toEqual([]);
  });

  it('notes which group each alert opens', () => {
    const result = plan([{ ...expiring, quantity: 1 }], {}, at(1, 8));

    expect(result.groups).toMatchObject({ low: 'fern', 'stock-expiry-2030-01-01': 'fern' });
  });
});
