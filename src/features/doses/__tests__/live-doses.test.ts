import { supabase } from '@/lib/supabase';

import { SETTLE_MS, watchDoses } from '../live-doses';

jest.mock('@/lib/supabase', () => ({
  supabase: { channel: jest.fn(), removeChannel: jest.fn(), realtime: { setAuth: jest.fn() } },
}));

type Listener = (message?: unknown) => void;

type FakeChannel = {
  listeners: { filter: object; listener: Listener }[];
  status: (status: string) => void;
  on: (type: string, filter: object, listener: Listener) => FakeChannel;
  subscribe: (callback: (status: string) => void) => FakeChannel;
};

function fakeChannel(): FakeChannel {
  const listeners: FakeChannel['listeners'] = [];
  const channel: FakeChannel = {
    listeners,
    status: (_status: string) => {},
    on: (_type, filter, listener) => {
      listeners.push({ filter, listener });
      return channel;
    },
    subscribe: (callback) => {
      channel.status = callback;
      return channel;
    },
  };
  return channel;
}

let channel: FakeChannel;
const onChange = jest.fn();
const onLive = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  channel = fakeChannel();
  jest.mocked(supabase.channel).mockReturnValue(channel as never);
  jest.mocked(supabase.realtime.setAuth).mockResolvedValue();
});

afterEach(() => jest.useRealTimers());

async function watch() {
  const stop = watchDoses(['rin', 'ari'], onChange, onLive);
  await Promise.resolve();
  return stop;
}

it("listens to these people's doses and medicines, and permissions, once signed in", async () => {
  await watch();

  expect(supabase.realtime.setAuth).toHaveBeenCalled();
  expect(channel.listeners.slice(0, 2).map(({ filter }) => filter)).toEqual(
    ['doses', 'medicines'].map((table) => ({
      event: '*',
      schema: 'public',
      table,
      filter: 'for_user_id=in.(rin,ari)',
    })),
  );
  expect(channel.listeners[2].filter).toEqual({
    event: '*',
    schema: 'public',
    table: 'care_permissions',
  });
});

it('listens for nothing when there is nobody to listen for', async () => {
  watchDoses([], onChange, onLive);
  await Promise.resolve();

  expect(supabase.channel).not.toHaveBeenCalled();
});

it('reports a burst of changes once', async () => {
  await watch();

  channel.listeners[0].listener();
  channel.listeners[0].listener();
  channel.listeners[1].listener();
  jest.advanceTimersByTime(SETTLE_MS);

  expect(onChange).toHaveBeenCalledTimes(1);
});

it('says whether changes are arriving, and catches up when they resume', async () => {
  await watch();
  const system = channel.listeners[3].listener;

  channel.status('CHANNEL_ERROR');
  system({ extension: 'postgres_changes', status: 'error' });
  jest.advanceTimersByTime(SETTLE_MS);
  expect(onLive.mock.calls).toEqual([[false], [false]]);
  expect(onChange).not.toHaveBeenCalled();

  channel.status('SUBSCRIBED');
  jest.advanceTimersByTime(SETTLE_MS);
  system({ extension: 'postgres_changes', status: 'ok' });
  jest.advanceTimersByTime(SETTLE_MS);
  expect(onLive).toHaveBeenLastCalledWith(true);
  // The join alone reloads nothing: changes start only after it.
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('removes the channel and says no more once stopped', async () => {
  const stop = await watch();
  channel.listeners[0].listener();

  stop();
  channel.status('CLOSED');
  jest.advanceTimersByTime(SETTLE_MS);

  expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
  expect(onLive).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it('does not subscribe if stopped first', async () => {
  watchDoses(['rin', 'ari'], onChange, onLive)();
  await Promise.resolve();

  expect(supabase.channel).not.toHaveBeenCalled();
});
