import { supabase } from '@/lib/supabase';

import { fetchDoses } from '../doses-api';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const now = Date.parse('2030-01-03T12:00:00Z');

function answer(reply: object) {
  const builder: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const name of ['select', 'eq', 'in', 'gte', 'lte', 'order', 'abortSignal']) {
    builder[name] = jest.fn(() => builder);
  }
  builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve(reply).then(resolve);
  (jest.mocked(supabase.from) as unknown as jest.Mock).mockReturnValue(builder);
  return builder;
}

const stored = {
  id: 'one',
  for_user_id: 'rin',
  scheduled_at: '2030-01-03T08:00:00+00:00',
  status: 'taken',
  revision: 1,
  acted_by: 'ari',
  acted_at: '2030-01-03T08:05:00+00:00',
  medicines: { name: 'Morning tablet', dose_text: '1 tablet' },
};

it("loads these people's doses for two days either side of now", async () => {
  const query = answer({ data: [stored], error: null });

  expect(await fetchDoses(['rin', 'ari'], now)).toEqual([
    {
      id: 'one',
      userId: 'rin',
      scheduledAt: Date.parse(stored.scheduled_at),
      status: 'taken',
      revision: 1,
      actedBy: 'ari',
      actedAt: Date.parse(stored.acted_at),
      medicine: 'Morning tablet',
      doseText: '1 tablet',
    },
  ]);
  expect(query.in.mock.calls).toEqual([['for_user_id', ['rin', 'ari']]]);
  // By person, never by group.
  expect(query.eq).not.toHaveBeenCalled();
  expect(query.gte).toHaveBeenCalledWith('scheduled_at', '2030-01-01T12:00:00.000Z');
  expect(query.lte).toHaveBeenCalledWith('scheduled_at', '2030-01-05T12:00:00.000Z');
});

it('asks nothing for nobody', async () => {
  expect(await fetchDoses([], now)).toEqual([]);
});

it('throws when the doses cannot be read', async () => {
  answer({ data: null, error: new Error('offline') });

  await expect(fetchDoses(['rin'], now)).rejects.toThrow('offline');
});
