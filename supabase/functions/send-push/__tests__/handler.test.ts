import { type Deps, handle, type Message, type Push, toMessage } from '../handler';

const SECRET = 'made-up-secret-for-tests-0123456789';
const request = { method: 'POST', secret: SECRET };

const missed = (id: number, token = `ExponentPushToken[device-${id}]`): Push => ({
  id,
  token,
  kind: 'missed',
  dose_id: 'dose-1',
  group_id: 'group-1',
});

function fakes(batches: Push[][], over: Partial<Deps> = {}) {
  const deps = {
    secret: SECRET,
    claim: jest.fn(async () => batches.shift() ?? []),
    send: jest.fn(async (messages: Message[]) => messages.map(() => ({ status: 'ok' as const }))),
    finish: jest.fn(async (_done: number[], _deadTokens: string[]) => {}),
    log: jest.fn(),
    ...over,
  };
  return deps satisfies Deps;
}

it.each([
  ['no secret sent', SECRET, null],
  ['a wrong secret', SECRET, `${SECRET}x`],
  ['a user token instead', SECRET, 'eyJhbGciOiJIUzI1NiJ9.e30.signature'],
  ['none configured', '', ''],
  ['a short one configured', 'short', 'short'],
])('refuses a call with %s, touching nothing', async (_, secret, given) => {
  const deps = fakes([[missed(1)]], { secret });

  expect((await handle({ method: 'POST', secret: given }, deps)).status).toBe(401);
  expect(deps.claim).not.toHaveBeenCalled();
  expect(deps.send).not.toHaveBeenCalled();
});

it('sends what is queued, batch by batch, and reports it done', async () => {
  const deps = fakes([[missed(1), missed(2)], [missed(3)]]);

  expect(await handle(request, deps)).toEqual({ status: 200, body: { sent: 3 } });
  expect(deps.finish).toHaveBeenCalledTimes(2);
  expect(deps.finish).toHaveBeenNthCalledWith(1, [1, 2], []);
  expect(deps.finish).toHaveBeenNthCalledWith(2, [3], []);
});

it('describes a missed dose without including private details', () => {
  expect(toMessage(missed(1))).toEqual({
    to: 'ExponentPushToken[device-1]',
    title: 'Missed dose',
    body: 'A dose in your group was marked missed.',
    data: { kind: 'missed', doseId: 'dose-1', groupId: 'group-1' },
    channelId: 'group-alerts',
    priority: 'high',
    tag: 'missed-group-1',
    ttl: 21600,
  });
});

it('keeps resync pushes silent', () => {
  expect(toMessage({ ...missed(2), kind: 'resync', dose_id: null, group_id: null })).toEqual({
    to: 'ExponentPushToken[device-2]',
    data: { kind: 'resync' },
    priority: 'high',
  });
});

it('forgets dead and malformed tokens, and leaves other failures to be retried', async () => {
  const deps = fakes([[missed(1), missed(2), missed(3, 'not-a-token')]], {
    send: jest.fn(async () => [
      { status: 'error' as const, details: { error: 'DeviceNotRegistered' } },
      { status: 'error' as const, details: { error: 'MessageRateExceeded' } },
    ]),
  });

  await handle(request, deps);

  expect(deps.send).toHaveBeenCalledWith([toMessage(missed(1)), toMessage(missed(2))]);
  expect(deps.finish).toHaveBeenCalledWith([3], ['not-a-token', 'ExponentPushToken[device-1]']);
});

it('marks nothing done when the request to Expo fails', async () => {
  const deps = fakes([[missed(1)]], {
    send: jest.fn(async () => {
      throw new Error('Expo answered 503');
    }),
  });

  expect((await handle(request, deps)).status).toBe(502);
  expect(deps.finish).not.toHaveBeenCalled();
});

it('describes a nudge without exposing names or dose details', () => {
  expect(toMessage({ ...missed(1), kind: 'nudge' })).toEqual({
    to: 'ExponentPushToken[device-1]',
    title: 'Dose nudge',
    body: 'Someone in your group nudged you to check a dose.',
    data: { kind: 'nudge', doseId: 'dose-1', groupId: 'group-1' },
    channelId: 'group-alerts',
    priority: 'high',
    tag: 'nudge-dose-1',
    ttl: 3600,
  });
});

it("writes each alert in the receiving phone's language, English by default", () => {
  expect(toMessage({ ...missed(1), language: 'hi' })).toMatchObject({
    title: 'छूटी हुई खुराक',
    body: 'आपके ग्रुप की एक खुराक छूट गई है।',
  });
  expect(toMessage({ ...missed(1), kind: 'nudge', language: 'hi' })).toMatchObject({
    title: 'खुराक की याद',
  });
  expect(toMessage({ ...missed(1), language: 'fr' })).toMatchObject({ title: 'Missed dose' });
});
