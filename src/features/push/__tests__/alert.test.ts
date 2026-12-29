import { isStockAlert, readAlert, stockAlertGroup } from '../alert';

const response = (content: object) => ({
  actionIdentifier: 'default',
  notification: { request: { content } },
});
const data = { kind: 'missed', doseId: 'dose-1', groupId: 'group-1' };

const read = { doseId: 'dose-1', groupId: 'group-1' };

it('reads a tapped nudge', () => {
  expect(readAlert(response({ data: { ...data, kind: 'nudge' } }))).toEqual({ kind: 'nudge', ...read });
});

it('reads one with no group', () => {
  expect(readAlert(response({ data: { ...data, groupId: null } }))).toEqual({
    kind: 'missed',
    doseId: 'dose-1',
    groupId: null,
  });
});

it('reads the dose and group from an alert, as an object or as the string Expo sends', () => {
  expect(readAlert(response({ data }))).toEqual({ kind: 'missed', ...read });
  expect(readAlert(response({ dataString: JSON.stringify(data) }))).toEqual({ kind: 'missed', ...read });
});

it.each([
  null,
  response({}),
  response({ dataString: '{' }),
  response({ data: { kind: 'resync' } }),
  response({ data: { kind: 'reminder', doseId: 'dose-1' } }),
])('ignores anything else: %j', (other) => {
  expect(readAlert(other)).toBeNull();
});

it('knows a tapped low-stock or expiry alert', () => {
  const response = { notification: { request: { content: { data: { kind: 'stock' } } } } };

  expect(isStockAlert(response)).toBe(true);
  expect(readAlert(response)).toBeNull();
});

it('reads the group a low-stock alert is about', () => {
  const tapped = (data: object) => ({ notification: { request: { content: { data } } } });

  expect(stockAlertGroup(tapped({ kind: 'stock', groupId: 'fern' }))).toBe('fern');
  expect(stockAlertGroup(tapped({ kind: 'stock' }))).toBeNull();
  expect(stockAlertGroup(tapped({ kind: 'missed', groupId: 'fern' }))).toBeNull();
});
