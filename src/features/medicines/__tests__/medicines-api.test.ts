import { supabase } from '@/lib/supabase';

import {
  addMedicine,
  fetchMedicine,
  type MedicineInput,
  newMedicineId,
  stopMedicine,
  updateMedicine,
} from '../medicines-api';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const from = jest.mocked(supabase.from) as unknown as jest.Mock;

/** A query builder whose every method returns itself and which resolves to `result`. */
function query(result: unknown) {
  const builder: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const method of ['select', 'update', 'eq', 'in', 'gte', 'order', 'maybeSingle']) {
    builder[method] = jest.fn(() => builder);
  }
  builder.then = (resolve: (value: unknown) => unknown) => resolve(result);
  from.mockReturnValue(builder);
  return builder;
}

const input: MedicineInput = {
  name: 'Morning tablet',
  doseText: '1 tablet',
  notes: '',
  startDate: '2026-12-12',
  endDate: null,
  quantity: null,
  expiryDate: null,
  repeatKind: 'weekly',
  repeatEvery: null,
  schedules: [
    { id: 's1', time: '08:00', days: [] },
    { id: null, time: '20:00', days: [1, 3] },
  ],
};

const args = {
  p_name: 'Morning tablet',
  p_dose_text: '1 tablet',
  p_start_date: '2026-12-12',
  p_repeat_kind: 'weekly',
  p_schedules: [
    { id: 's1', time_of_day: '08:00', days_of_week: [] },
    { id: null, time_of_day: '20:00', days_of_week: [1, 3] },
  ],
};

beforeEach(() => jest.clearAllMocks());

it('saves a new medicine and its times in one call', async () => {
  rpc.mockResolvedValue({ error: null });

  await addMedicine('m1', 'ari', input);

  // No group: the server chooses the home.
  expect(rpc.mock.calls).toEqual([
    ['add_medicine', { p_medicine_id: 'm1', p_group_id: null, p_for_user_id: 'ari', ...args }],
  ]);
  expect(from).not.toHaveBeenCalled();
});

it('edits without naming an owner, sending notes and end date when there are any', async () => {
  rpc.mockResolvedValue({ error: null });

  await updateMedicine('m1', { ...input, notes: 'With food', endDate: '2026-12-31' });

  expect(rpc).toHaveBeenCalledWith('update_medicine', {
    p_medicine_id: 'm1',
    ...args,
    p_notes: 'With food',
    p_end_date: '2026-12-31',
  });
});

it('passes database errors on', async () => {
  const error = { code: 'PT409' };
  rpc.mockResolvedValue({ error });

  await expect(addMedicine('m1', 'ari', input)).rejects.toBe(error);
  await expect(updateMedicine('m1', input)).rejects.toBe(error);
});

it('reads a medicine with its times in order', async () => {
  query({
    error: null,
    data: {
      id: 'm1',
      group_id: 'fern',
      for_user_id: 'ari',
      added_by: null,
      name: 'Morning tablet',
      dose_text: '1 tablet',
      notes: null,
      start_date: '2026-12-12',
      end_date: null,
      active: true,
      expiry_date: '2027-03-01',
      quantity: '12.50',
      photo_key: null,
      schedules: [
        { id: 's2', time_of_day: '20:00:00', days_of_week: [3, 1] },
        { id: 's1', time_of_day: '08:00:00', days_of_week: [] },
      ],
    },
  });

  expect(await fetchMedicine('m1')).toMatchObject({
    groupId: 'fern',
    forUserId: 'ari',
    addedBy: null,
    quantity: 12.5,
    expiryDate: '2027-03-01',
    photoKey: null,
    schedules: [
      { id: 's1', time: '08:00', days: [] },
      { id: 's2', time: '20:00', days: [1, 3] },
    ],
  });
});

it.each([
  [{ data: null, error: null }],
  [{ data: null, error: { code: '22P02' } }],
])('finds nothing for %j', async (result) => {
  query(result);

  expect(await fetchMedicine('nope')).toBeNull();
});

it('stops a medicine without deleting it', async () => {
  const builder = query({ data: [{ id: 'm1' }], error: null });

  await stopMedicine('m1');

  expect(builder.update).toHaveBeenCalledWith({ active: false });
  expect(builder.eq).toHaveBeenCalledWith('id', 'm1');
});

it('does not claim to have stopped a medicine it cannot see', async () => {
  query({ data: [], error: null });

  await expect(stopMedicine('m1')).rejects.toMatchObject({ code: 'PT404' });
});

it('makes a different id each time', () => {
  const ids = [newMedicineId(), newMedicineId()];

  expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(ids[1]).not.toBe(ids[0]);
});
