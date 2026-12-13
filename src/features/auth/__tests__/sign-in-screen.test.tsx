import { fireEvent, render, screen } from '@testing-library/react-native';

import { isGoogleSignInConfigured, signInWithGoogle } from '../google-sign-in';
import { SignInScreen } from '../sign-in-screen';

jest.mock('../google-sign-in', () => ({
  isGoogleSignInConfigured: jest.fn(),
  signInWithGoogle: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(isGoogleSignInConfigured).mockReturnValue(true);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

it('says so when Google sign-in is not set up, and does not try it', async () => {
  jest.mocked(isGoogleSignInConfigured).mockReturnValue(false);
  await render(<SignInScreen />);

  // Announced by TalkBack.
  expect(screen.getByText("Google sign-in isn't set up yet").props.accessibilityLiveRegion).toBe(
    'polite',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
  expect(signInWithGoogle).not.toHaveBeenCalled();
});

it('shows progress while signing in', async () => {
  jest.mocked(signInWithGoogle).mockReturnValue(new Promise(() => {}));
  await render(<SignInScreen />);

  await fireEvent.press(screen.getByText('Continue with Google'));

  expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
});

it('shows an error and restores the button when sign-in fails', async () => {
  jest.mocked(signInWithGoogle).mockRejectedValue(new Error('network'));
  await render(<SignInScreen />);

  await fireEvent.press(screen.getByText('Continue with Google'));

  expect(await screen.findByText("Couldn't sign in. Try again.")).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
});

it('returns quietly when the chooser is closed', async () => {
  jest.mocked(signInWithGoogle).mockResolvedValue('cancelled');
  await render(<SignInScreen />);

  await fireEvent.press(screen.getByText('Continue with Google'));

  expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  expect(screen.queryByText("Couldn't sign in. Try again.")).toBeNull();
});
