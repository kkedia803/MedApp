import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { TodaysDoses } from '../todays-doses';

jest.mock('@/features/auth/auth-provider', () => ({ useAuth: () => ({ profile: null }) }));
jest.mock('../use-doses', () => ({ useDoses: jest.fn(), useNow: jest.fn() }));
jest.mock('../as-needed', () => ({ AsNeededList: () => null, asNeededToday: () => [] }));
jest.mock('../member-doses', () => ({ MemberDoses: () => null }));

it('shows nothing once the profile is gone', async () => {
  await render(<TodaysDoses groupId="fern" memberId="rin" heading={<Text>Heading</Text>} />);

  expect(screen.toJSON()).toBeNull();
});
