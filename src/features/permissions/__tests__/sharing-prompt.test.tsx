import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { inGroup } from '../../../../jest/people';
import { circleOf } from '../circle';
import { SharingPrompt } from '../sharing-prompt';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const viewer = { id: 'rin', name: 'Rin', timezone: 'UTC' };
const rin = { userId: 'rin', name: 'Rin', isAdmin: false, timezone: 'UTC' };
const circle = (groups: Record<string, boolean | null>) =>
  circleOf(
    viewer,
    Object.entries(groups).flatMap(([group, shares]) => inGroup(group, [rin], { rin: shares })),
    { editors: [], editable: [] },
  );
const asked = 'You are in more than one group. Choose which of them see your medicines.';

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

async function show(groups: Record<string, boolean | null>) {
  const view = await render(<SharingPrompt circle={circle(groups)} />);
  await act(async () => {});
  return view;
}

it('asks someone in several groups who has not answered for all', async () => {
  await show({ fern: null, oak: null });

  await fireEvent.press(screen.getByText('Choose'));

  expect(router.push).toHaveBeenCalledWith('/groups');
});

it.each([[{ fern: null }], [{ fern: true, oak: false }]])('does not ask for %j', async (groups) => {
  await show(groups);

  expect(screen.queryByText(asked)).toBeNull();
});

it('stays away after Later, until there is another group to ask about', async () => {
  const first = await show({ fern: null, oak: null });
  await fireEvent.press(screen.getByText('Later'));
  expect(screen.queryByText(asked)).toBeNull();
  await first.unmount();

  const second = await show({ fern: null, oak: null });
  expect(screen.queryByText(asked)).toBeNull();
  await second.unmount();

  await show({ fern: null, oak: null, elm: null });
  expect(screen.getByText(asked)).toBeTruthy();
});
