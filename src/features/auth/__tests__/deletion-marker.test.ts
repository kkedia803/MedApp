import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  CHECK_WAIT_MS,
  confirmDeletion,
  markDeletion,
  readDeletionMarker,
  settleDeletion,
} from '../deletion-marker';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const asked = { userId: 'rin', confirmed: false };

beforeEach(async () => {
  await AsyncStorage.clear();
  await markDeletion('rin');
});

it('drops the note when the account exists', async () => {
  await settleDeletion('rin', async () => true);

  expect(await readDeletionMarker()).toBeNull();
});

it('confirms a deletion when the account is gone, and a repeat keeps that', async () => {
  await settleDeletion('rin', async () => false);
  await markDeletion('rin');

  expect(await readDeletionMarker()).toEqual({ userId: 'rin', confirmed: true });
});

it('changes nothing when the answer is an error', async () => {
  await settleDeletion('rin', async () => {
    throw new Error('offline');
  });

  expect(await readDeletionMarker()).toEqual(asked);
});

it('stops waiting for an answer, and changes nothing', async () => {
  jest.useFakeTimers();
  const settling = settleDeletion('rin', () => new Promise<boolean>(() => {}));

  await jest.advanceTimersByTimeAsync(CHECK_WAIT_MS);
  await settling;

  expect(await readDeletionMarker()).toEqual(asked);
  jest.useRealTimers();
});

it('does not ask about another user, or once confirmed', async () => {
  const exists = jest.fn(async () => true);

  await settleDeletion('ari', exists);
  await confirmDeletion('rin');
  await settleDeletion('rin', exists);

  expect(exists).not.toHaveBeenCalled();
});
