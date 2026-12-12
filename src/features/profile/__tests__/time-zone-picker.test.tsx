import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { REFOCUS_DELAY_MS, TimeZonePicker } from '../time-zone-picker';

const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
const trigger = () => screen.getByRole('button', { name: /^Time zone/ });
// Modal events do not bubble, so fire them on the Modal itself.
const modal = () => screen.container.queryAll((node) => node.type === 'Modal')[0];
/** What was focused last, described by its role and accessible name. */
function focused() {
  const [target, type] = focus.mock.lastCall as unknown as [{ props: Record<string, string> }, string];
  expect(type).toBe('focus');
  return target.props.accessibilityLabel ?? target.props.accessibilityRole;
}

beforeEach(() => {
  jest.useFakeTimers();
  focus.mockClear();
});
afterEach(() => jest.useRealTimers());

async function open() {
  await render(<TimeZonePicker value="Asia/Kolkata" onChange={jest.fn()} />);
  await fireEvent.press(trigger());
  await fireEvent(modal(), 'show');
}

const wait = () => act(() => jest.advanceTimersByTime(REFOCUS_DELAY_MS));

it('focuses the heading when the list opens', async () => {
  await open();

  expect(focus).toHaveBeenCalledTimes(1);
  expect(focused()).toBe('header');
});

it.each([
  [
    'choosing a zone',
    async () => {
      await fireEvent.changeText(screen.getByLabelText('Search time zones'), 'london');
      await fireEvent.press(screen.getByText('Europe/London'));
    },
  ],
  ['Close', () => fireEvent.press(screen.getByRole('button', { name: 'Close' }))],
  ['Android Back', () => fireEvent(modal(), 'requestClose')],
])('returns focus to the picker button after %s', async (_name, leave) => {
  await open();

  await leave();
  expect(screen.queryByRole('header', { name: 'Choose time zone' })).toBeNull();
  await wait();

  expect(focus).toHaveBeenCalledTimes(2);
  expect(focused()).toBe('Time zone, Asia/Kolkata. Change');
});
