import { readTap } from '../response';

const data = {
  doseId: 'dose-1',
  userId: 'rin',
  revision: 2,
  scheduledAt: 1000,
  medicine: 'Morning tablet',
};

const response = (content: object) => ({
  actionIdentifier: 'taken',
  notification: { date: 123, request: { identifier: 'dose-dose-1', content } },
});

it('reads the same tap from the listener and from the background task', () => {
  const expected = { action: 'taken', data, key: 'dose-1|123|taken' };

  expect(readTap(response({ data: { ...data, kind: 'reminder' } }))).toEqual(expected);
  expect(readTap(response({ dataString: JSON.stringify(data) }))).toEqual(expected);
});

it.each([
  ['nothing', undefined],
  ['a push message', { data: { dataString: '{}' }, notification: null }],
  ['other data', response({ data: { doseId: 'dose-1' } })],
  ['broken JSON', response({ dataString: '{' })],
])('ignores %s', (_name, value) => {
  expect(readTap(value)).toBeNull();
});
