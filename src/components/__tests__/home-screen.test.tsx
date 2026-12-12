import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAuth } from '@/features/auth/auth-provider';

import { HomeScreen } from '../home-screen';

jest.mock('@/features/auth/auth-provider', () => ({ useAuth: jest.fn() }));

function signedInAs(signOut: () => Promise<void>) {
  jest.mocked(useAuth).mockReturnValue({
    profile: { id: 'user-a', display_name: 'Rin', phone: null, timezone: 'UTC' },
    signOut,
  } as unknown as ReturnType<typeof useAuth>);
}

describe('HomeScreen', () => {
  it('shows who is signed in', async () => {
    signedInAs(jest.fn());
    await render(<HomeScreen />);

    expect(screen.getByText('Signed in as Rin')).toBeTruthy();
  });

  it('says so when signing out fails', async () => {
    signedInAs(jest.fn().mockRejectedValue(new Error('offline')));
    await render(<HomeScreen />);

    await fireEvent.press(screen.getByText('Sign out'));

    expect(await screen.findByText("Couldn't sign out. Try again.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled();
  });
});
