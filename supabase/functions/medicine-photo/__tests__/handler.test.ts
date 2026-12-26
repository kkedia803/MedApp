import { type Deps, handle, LINK_SECONDS, MAX_BYTES, type Request } from '../handler';

const SECRET = 'made-up-secret-for-tests-0123456789';
const MEDICINE = 'c0000000-0000-4000-8000-000000000001';
const OTHER = 'c0000000-0000-4000-8000-000000000002';
const KEY = `medicines/${MEDICINE}/${'a'.repeat(32)}.jpg`;
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);

// Any arguments: a test replaces a method with a shorter one that ignores them.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Mocks = {
  [K in keyof Deps]: Deps[K] extends (...args: any[]) => infer R ? jest.Mock<R, any[]> : Deps[K];
};
/* eslint-enable @typescript-eslint/no-explicit-any */

function fakes(over: Partial<Mocks> = {}): Mocks {
  const deps = {
    secret: SECRET,
    configured: true,
    userFor: jest.fn(async (token: string) => (token === 'good' ? 'user-1' : null)),
    visible: jest.fn(async (_token: string, ids: string[]) =>
      ids.filter((id) => id === MEDICINE).map((id) => ({ id, photo_key: KEY })),
    ),
    setPhoto: jest.fn(async () => true),
    reserve: jest.fn(async () => {}),
    newKey: jest.fn((id: string) => `medicines/${id}/${'b'.repeat(32)}.jpg`),
    put: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    link: jest.fn(async (key: string) => `https://files.example.test/${key}?signed`),
    claim: jest.fn(async () => [] as { id: number; photo_key: string }[]),
    finish: jest.fn(async () => {}),
    log: jest.fn(),
    ...over,
  };
  return deps;
}

const call = (over: Partial<Request>): Request => ({
  method: 'POST',
  action: 'upload',
  token: 'good',
  secret: null,
  medicineId: MEDICINE,
  bytes: jpeg,
  ...over,
});

describe('who may call', () => {
  it.each([
    ['upload', { action: 'upload' }],
    ['view', { action: 'view', json: { medicine_ids: [MEDICINE] } }],
    ['remove', { action: 'remove' }],
  ])('refuses %s without a valid sign-in, touching nothing', async (_, over) => {
    for (const token of [null, '', 'forged']) {
      const deps = fakes();
      const reply = await handle(call({ ...(over as Partial<Request>), token }), deps);

      expect(reply.status).toBe(401);
      expect(deps.put).not.toHaveBeenCalled();
      expect(deps.visible).not.toHaveBeenCalled();
      expect(deps.setPhoto).not.toHaveBeenCalled();
    }
  });

  it('refuses a user token on purge, and a wrong or short secret', async () => {
    for (const [secret, given] of [
      [SECRET, null],
      [SECRET, 'good'],
      [SECRET, `${SECRET}x`],
      ['short', 'short'],
      ['', ''],
    ] as [string, string | null][]) {
      const deps = fakes({ secret });
      const reply = await handle(
        call({ action: 'purge', token: 'good', secret: given, bytes: undefined }),
        deps,
      );
      expect(reply.status).toBe(401);
      expect(deps.claim).not.toHaveBeenCalled();
    }
  });

  it('answers only POST, and only known actions', async () => {
    expect((await handle(call({ method: 'GET' }), fakes())).status).toBe(405);
    expect((await handle(call({ action: 'delete-everything' }), fakes())).status).toBe(400);
    expect((await handle(call({ action: null }), fakes())).status).toBe(400);
  });

  it('says so when the storage is not set up, to signed-in users only', async () => {
    const deps = fakes({ configured: false });
    expect((await handle(call({}), deps)).body).toEqual({ error: 'not-configured' });
    expect((await handle(call({ token: 'forged' }), deps)).status).toBe(401);
    expect(deps.put).not.toHaveBeenCalled();
    expect((await handle(call({ action: 'purge', secret: SECRET }), deps)).status).toBe(503);
  });
});

describe('upload', () => {
  it('stores a JPEG under the medicine and records it as the caller', async () => {
    const deps = fakes();
    const reply = await handle(call({}), deps);

    expect(reply).toEqual({
      status: 200,
      body: { photo_key: `medicines/${MEDICINE}/${'b'.repeat(32)}.jpg` },
    });
    expect(deps.put).toHaveBeenCalledWith(`medicines/${MEDICINE}/${'b'.repeat(32)}.jpg`, jpeg);
    expect(deps.setPhoto).toHaveBeenCalledWith('user-1', MEDICINE, expect.stringContaining(MEDICINE));
  });

  it('refuses a medicine the caller cannot see, before storing anything', async () => {
    const deps = fakes();
    const reply = await handle(call({ medicineId: OTHER }), deps);

    expect(reply.status).toBe(404);
    expect(deps.put).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', new Uint8Array(), 400],
    ['too much', new Uint8Array(MAX_BYTES + 1).fill(0xff), 413],
    ['a JPEG cut short', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), 415],
    ['a PNG', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), 415],
    ['text', new TextEncoder().encode('<html>'), 415],
  ])('refuses %s', async (_, bytes, status) => {
    const deps = fakes();

    expect((await handle(call({ bytes }), deps)).status).toBe(status);
    expect(deps.put).not.toHaveBeenCalled();
  });

  it('refuses a missing or malformed medicine id', async () => {
    for (const medicineId of [null, '', 'not-a-uuid', `${MEDICINE}/../x`]) {
      const deps = fakes();
      expect((await handle(call({ medicineId }), deps)).status).toBe(400);
      expect(deps.put).not.toHaveBeenCalled();
    }
  });

  const newKey = `medicines/${MEDICINE}/${'b'.repeat(32)}.jpg`;
  const lost = () =>
    jest.fn(async () => {
      throw new Error('connection reset');
    });

  it('notes the file before storing it, so an unrecorded one is swept', async () => {
    const deps = fakes();
    await handle(call({}), deps);

    expect(deps.reserve).toHaveBeenCalledWith(newKey);
    expect(deps.reserve.mock.invocationCallOrder[0]).toBeLessThan(deps.put.mock.invocationCallOrder[0]);
  });

  it('stores nothing when the file cannot be noted', async () => {
    const deps = fakes({ reserve: lost() });

    expect((await handle(call({}), deps)).status).toBe(502);
    expect(deps.put).not.toHaveBeenCalled();
  });

  it('answers a refusal, leaving the file to the sweep', async () => {
    const deps = fakes({ setPhoto: jest.fn(async () => false) });

    expect((await handle(call({}), deps)).status).toBe(409);
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it('answers success when recording failed late but the database has the file', async () => {
    const deps = fakes({
      setPhoto: lost(),
      visible: jest.fn(async () => [{ id: MEDICINE, photo_key: newKey }]),
    });

    expect(await handle(call({}), deps)).toEqual({ status: 200, body: { photo_key: newKey } });
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['the database does not show it', false],
    ['the database cannot be asked', true],
  ])('never deletes on a doubtful answer: %s', async (_, lookupFails) => {
    let asked = 0;
    const deps = fakes({
      setPhoto: lost(),
      visible: jest.fn(async (_token: string, ids: string[]) => {
        if (++asked > 1 && lookupFails) throw new Error('still down');
        return ids.map((id) => ({ id, photo_key: KEY }));
      }),
    });

    expect((await handle(call({}), deps)).status).toBe(502);
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it('answers a storage failure without recording anything or logging a key', async () => {
    const deps = fakes({
      put: jest.fn(async () => {
        throw new Error(`boom ${KEY}`);
      }),
    });
    const reply = await handle(call({}), deps);

    expect(reply.status).toBe(502);
    expect(deps.setPhoto).not.toHaveBeenCalled();
    expect(JSON.stringify(deps.log.mock.calls)).not.toContain('medicines/');
  });
});

describe('view', () => {
  it('leaves out one file that cannot be linked and keeps the others', async () => {
    const deps = fakes({
      visible: jest.fn(async () => [
        { id: MEDICINE, photo_key: KEY },
        { id: OTHER, photo_key: 'gone' },
      ]),
      link: jest.fn(async (key: string) => {
        if (key === 'gone') throw new Error('not found');
        return `/storage/v1/object/sign/${key}`;
      }),
    });
    const reply = await handle(call({ action: 'view', json: { medicine_ids: [MEDICINE, OTHER] } }), deps);

    expect(reply.status).toBe(200);
    expect(Object.keys(reply.body.links as object)).toEqual([MEDICINE]);
  });

  it('gives an expiring link for each photo the caller can see', async () => {
    const deps = fakes();
    const reply = await handle(
      call({ action: 'view', bytes: undefined, json: { medicine_ids: [MEDICINE, OTHER] } }),
      deps,
    );

    expect(reply.body).toEqual({
      links: { [MEDICINE]: { key: KEY, url: `https://files.example.test/${KEY}?signed` } },
      expires_in: LINK_SECONDS,
    });
    expect(deps.link).toHaveBeenCalledTimes(1);
    expect(deps.link).toHaveBeenCalledWith(KEY, LINK_SECONDS);
  });

  it('leaves out medicines without a photo', async () => {
    const deps = fakes({ visible: jest.fn(async () => [{ id: MEDICINE, photo_key: null }]) });
    const reply = await handle(
      call({ action: 'view', bytes: undefined, json: { medicine_ids: [MEDICINE] } }),
      deps,
    );

    expect(reply.body.links).toEqual({});
    expect(deps.link).not.toHaveBeenCalled();
  });

  it.each([
    [undefined],
    [{}],
    [{ medicine_ids: [] }],
    [{ medicine_ids: 'x' }],
    [{ medicine_ids: ['nope'] }],
    [{ medicine_ids: Array(51).fill(MEDICINE) }],
  ])('refuses a bad list %#', async (json) => {
    const deps = fakes();

    expect((await handle(call({ action: 'view', bytes: undefined, json }), deps)).status).toBe(400);
    expect(deps.visible).not.toHaveBeenCalled();
  });
});

describe('remove', () => {
  it('clears the photo; the file is deleted later by the purge', async () => {
    const deps = fakes();
    const reply = await handle(call({ action: 'remove', bytes: undefined }), deps);

    expect(reply.status).toBe(200);
    expect(deps.setPhoto).toHaveBeenCalledWith('user-1', MEDICINE, null);
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it('refuses a medicine the caller cannot see', async () => {
    const deps = fakes();
    const reply = await handle(call({ action: 'remove', medicineId: OTHER, bytes: undefined }), deps);

    expect(reply.status).toBe(404);
    expect(deps.setPhoto).not.toHaveBeenCalled();
  });
});

describe('purge', () => {
  const purgeCall = call({ action: 'purge', token: null, secret: SECRET, bytes: undefined });

  it('deletes what is queued and reports it done, batch by batch', async () => {
    const batches = [
      [
        { id: 1, photo_key: 'k1' },
        { id: 2, photo_key: 'k2' },
      ],
      [{ id: 3, photo_key: 'k3' }],
      [],
    ];
    const deps = fakes({ claim: jest.fn(async () => batches.shift() ?? []) });
    const reply = await handle(purgeCall, deps);

    expect(reply).toEqual({ status: 200, body: { removed: 3 } });
    expect(deps.remove.mock.calls.map((c) => c[0])).toEqual(['k1', 'k2', 'k3']);
    expect(deps.finish.mock.calls).toEqual([[[1, 2]], [[3]]]);
  });

  it('reports only the files it deleted, leaving a failed one to be tried again', async () => {
    const batches = [
      [
        { id: 1, photo_key: 'k1' },
        { id: 2, photo_key: 'k2' },
      ],
    ];
    const deps = fakes({
      claim: jest.fn(async () => batches.shift() ?? []),
      remove: jest.fn(async (key: string) => {
        if (key === 'k1') throw new Error('storage said no');
      }),
    });
    const reply = await handle(purgeCall, deps);

    expect(reply.body).toEqual({ removed: 1 });
    expect(deps.finish).toHaveBeenCalledWith([2]);
    expect(JSON.stringify(deps.log.mock.calls)).not.toContain('k1');
  });

  it('stops asking when every deletion in a batch failed', async () => {
    const deps = fakes({
      claim: jest.fn(async () => [{ id: 1, photo_key: 'k1' }]),
      remove: jest.fn(async () => {
        throw new Error('down');
      }),
    });
    await handle(purgeCall, deps);

    expect(deps.claim).toHaveBeenCalledTimes(1);
    expect(deps.finish).not.toHaveBeenCalled();
  });
});
