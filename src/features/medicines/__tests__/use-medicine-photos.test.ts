import { renderHook, waitFor } from '@testing-library/react-native';

import { fetchPhotoLinks } from '../photo-api';
import { useMedicinePhotos } from '../use-medicine-photos';

// The real photo-api is replaced globally in jest.setup.js.
const fetchLinks = jest.mocked(fetchPhotoLinks);

// The hook keeps links between calls, so each test uses keys of its own.
let run = 0;
const withPhoto = (id: string, key: string) => ({ id, photoKey: key });

beforeEach(() => {
  run++;
  fetchLinks.mockReset().mockResolvedValue({});
  jest.useRealTimers();
});

it('asks only for medicines that have a photo, and gives their links by id', async () => {
  const key = `k-${run}`;
  fetchLinks.mockResolvedValue({ m1: { key, url: `https://files.test/${key}` } });

  const { result } = await renderHook(() =>
    useMedicinePhotos([withPhoto('m1', key), { id: 'm2', photoKey: null }]),
  );

  await waitFor(() => expect(result.current).toEqual({ m1: `https://files.test/${key}` }));
  expect(fetchLinks).toHaveBeenCalledTimes(1);
  expect(fetchLinks).toHaveBeenCalledWith(['m1']);
});

it('does not ask at all when no medicine has a photo', async () => {
  const { result } = await renderHook(() => useMedicinePhotos([{ id: 'm1', photoKey: null }]));

  expect(result.current).toEqual({});
  expect(fetchLinks).not.toHaveBeenCalled();
});

it('reuses a link it has, instead of asking again', async () => {
  const key = `k-${run}`;
  fetchLinks.mockResolvedValue({ m1: { key, url: `https://files.test/${key}` } });
  const first = await renderHook(() => useMedicinePhotos([withPhoto('m1', key)]));
  await waitFor(() => expect(first.result.current.m1).toBeTruthy());
  fetchLinks.mockClear();

  const again = await renderHook(() => useMedicinePhotos([withPhoto('m1', key)]));

  expect(again.result.current.m1).toBe(`https://files.test/${key}`);
  expect(fetchLinks).not.toHaveBeenCalled();
});

it('asks again for a replaced photo, which has another key', async () => {
  const old = `old-${run}`;
  const fresh = `new-${run}`;
  fetchLinks.mockResolvedValueOnce({ m1: { key: old, url: 'https://files.test/old' } });
  const { result, rerender } = await renderHook(
    ({ key }: { key: string }) => useMedicinePhotos([withPhoto('m1', key)]),
    { initialProps: { key: old } },
  );
  await waitFor(() => expect(result.current.m1).toBe('https://files.test/old'));

  fetchLinks.mockResolvedValueOnce({ m1: { key: fresh, url: 'https://files.test/new' } });
  await rerender({ key: fresh });

  await waitFor(() => expect(result.current.m1).toBe('https://files.test/new'));
});

it('shows nothing, quietly, when the links cannot be fetched', async () => {
  fetchLinks.mockRejectedValue(new Error('offline'));

  const { result } = await renderHook(() => useMedicinePhotos([withPhoto('m1', `k-${run}`)]));

  await waitFor(() => expect(fetchLinks).toHaveBeenCalled());
  expect(result.current).toEqual({});
});

it('asks in batches of 50', async () => {
  const many = Array.from({ length: 120 }, (_, i) => withPhoto(`m${i}`, `k-${run}-${i}`));

  await renderHook(() => useMedicinePhotos(many));

  await waitFor(() => expect(fetchLinks).toHaveBeenCalledTimes(3));
  expect(fetchLinks.mock.calls.map((call) => call[0].length)).toEqual([50, 50, 20]);
});

describe('on a screen that stays open', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('tries again after a failed fetch', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const key = `k-${run}`;
    fetchLinks.mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(() => useMedicinePhotos([withPhoto('m1', key)]));
    await waitFor(() => expect(fetchLinks).toHaveBeenCalledTimes(1));
    expect(result.current).toEqual({});

    fetchLinks.mockResolvedValue({ m1: { key, url: 'https://files.test/later' } });
    await jest.advanceTimersByTimeAsync(5 * 60 * 1000);

    await waitFor(() => expect(result.current.m1).toBe('https://files.test/later'));
  });

  it('renews a link before the hour is up', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const key = `k-${run}`;
    fetchLinks.mockResolvedValue({ m1: { key, url: 'https://files.test/first' } });
    const { result } = await renderHook(() => useMedicinePhotos([withPhoto('m1', key)]));
    await waitFor(() => expect(result.current.m1).toBe('https://files.test/first'));

    fetchLinks.mockResolvedValue({ m1: { key, url: 'https://files.test/second' } });
    await jest.advanceTimersByTimeAsync(55 * 60 * 1000);

    await waitFor(() => expect(result.current.m1).toBe('https://files.test/second'));
  });
});
