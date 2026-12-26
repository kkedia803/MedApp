import { ImageManipulator } from 'expo-image-manipulator';

import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

import { PhotoError, photoProblemText } from '../photo-error';

// The real photo-api; the global mock in jest.setup.js is for the screens.
jest.unmock('@/features/medicines/photo-api');
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchPhotoLinks, preparePhoto, removePhoto, uploadPhoto } = require('../photo-api') as typeof import('../photo-api');

const invoke = jest.mocked(supabase.functions.invoke) as unknown as jest.Mock;

/** What supabase-js hands back for a function that answered with an error status. */
const answered = (status: number, body: unknown) => ({
  data: null,
  error: Object.assign(new Error('non-2xx'), {
    name: 'FunctionsHttpError',
    context: new Response(JSON.stringify(body), { status }),
  }),
});

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn(async () => ({ blob: async () => ({ size: 1000 }) })) as unknown as typeof fetch;
});

describe('preparePhoto', () => {
  const manipulate = () => jest.mocked(ImageManipulator.manipulate).mock.results[0].value;

  it('shrinks a large landscape photo by its width', async () => {
    expect(await preparePhoto('file:///big.jpg', 4000, 3000)).toBe('file:///prepared.jpg');

    expect(manipulate().resize).toHaveBeenCalledWith({ width: 1024 });
  });

  it('shrinks a large portrait photo by its height', async () => {
    await preparePhoto('file:///tall.jpg', 3000, 4000);

    expect(manipulate().resize).toHaveBeenCalledWith({ height: 1024 });
  });

  it('keeps a small photo its size, but still saves it again as a JPEG', async () => {
    await preparePhoto('file:///small.jpg', 800, 600);

    expect(manipulate().resize).not.toHaveBeenCalled();
    expect(manipulate().renderAsync).toHaveBeenCalled();
  });
});

describe('uploadPhoto', () => {
  it('sends the file to the function for that medicine', async () => {
    invoke.mockResolvedValue({ data: { photo_key: 'k' }, error: null });

    await uploadPhoto('m1', 'file:///prepared.jpg');

    expect(invoke).toHaveBeenCalledWith('medicine-photo', {
      method: 'POST',
      headers: { 'x-action': 'upload', 'x-medicine-id': 'm1' },
      body: { size: 1000 },
    });
  });

  it('does not send a file that is too large', async () => {
    global.fetch = jest.fn(async () => ({ blob: async () => ({ size: 2 * 1024 * 1024 }) })) as never;

    await expect(uploadPhoto('m1', 'file:///huge.jpg')).rejects.toMatchObject({ problem: 'too-large' });
    expect(invoke).not.toHaveBeenCalled();
  });

  it.each([
    ['storage not set up', answered(503, { error: 'not-configured' }), 'not-configured'],
    ['too large for the server', answered(413, { error: 'x' }), 'too-large'],
    ['refused', answered(404, { error: 'medicine not found' }), 'refused'],
    ['a server fault', answered(502, { error: 'x' }), 'failed'],
    ['no network', { data: null, error: Object.assign(new Error('x'), { name: 'FunctionsFetchError' }) }, 'offline'],
    ['something else', { data: null, error: new Error('odd') }, 'failed'],
  ])('reports %s', async (_, reply, problem) => {
    invoke.mockResolvedValue(reply);

    await expect(uploadPhoto('m1', 'file:///p.jpg')).rejects.toMatchObject({ problem });
  });
});

it('removes a photo by medicine', async () => {
  invoke.mockResolvedValue({ data: { ok: true }, error: null });

  await removePhoto('m1');

  expect(invoke).toHaveBeenCalledWith('medicine-photo', {
    method: 'POST',
    headers: { 'x-action': 'remove', 'x-medicine-id': 'm1' },
  });
});

describe('fetchPhotoLinks', () => {
  it('asks for the links of the given medicines', async () => {
    invoke.mockResolvedValue({ data: { links: { m1: { key: 'k', url: '/storage/v1/sign/k' } } }, error: null });

    // The path is put after the project's own address.
    expect(await fetchPhotoLinks(['m1', 'm2'])).toEqual({
      m1: { key: 'k', url: `${config.supabaseUrl}/storage/v1/sign/k` },
    });
    expect(invoke).toHaveBeenCalledWith('medicine-photo', {
      method: 'POST',
      headers: { 'x-action': 'view' },
      body: { medicine_ids: ['m1', 'm2'] },
    });
  });

  it('gives none when the answer has none, and throws on an error', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: null });
    expect(await fetchPhotoLinks(['m1'])).toEqual({});

    invoke.mockResolvedValueOnce(answered(503, { error: 'not-configured' }));
    await expect(fetchPhotoLinks(['m1'])).rejects.toBeInstanceOf(PhotoError);
  });
});

it.each([
  ['not-configured', "Photos aren't set up yet."],
  ['offline', "Couldn't reach MedApp. Check your connection."],
  ['too-large', 'That photo is too large.'],
  ['refused', "Couldn't save the photo."],
  ['failed', "Couldn't save the photo."],
] as const)('says %s in words', (problem, words) => {
  expect(photoProblemText(new PhotoError(problem))).toBe(words);
});

it('says the plain thing for an error it does not know', () => {
  expect(photoProblemText(new Error('x'))).toBe("Couldn't save the photo.");
  expect(photoProblemText(null)).toBe("Couldn't save the photo.");
});
