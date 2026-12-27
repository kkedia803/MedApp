import { isStockAlert, readAlert, stockAlertGroup } from '../alert';

const response = (content: object) => ({
  actionIdentifier: 'default',
  notification: { request: { content } },
});
const data = { kind: 'missed', doseId: 'dose-1', groupId: 'group-1' };

it('opens the group of a tapped nudge', () => {
  expect(readAlert(response({ data: { ...data, kind: 'nudge' } }))).toEqual({ groupId: 'group-1' });
});

it('reads the group from an alert, as an object or as the string Expo sends', () => {
  expect(readAlert(response({ data }))).toEqual({ groupId: 'group-1' });
  expect(readAlert(response({ dataString: JSON.stringify(data) }))).toEqual({ groupId: 'group-1' });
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
