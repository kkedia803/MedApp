import { renderHook } from '@testing-library/react-native';

import { useSideBySide } from '../use-large-text';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const fontScale = (scale: number) =>
  jest
    .requireMock<{ default: jest.Mock }>('react-native/Libraries/Utilities/useWindowDimensions')
    .default.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: scale });

it('keeps one line at ordinary sizes', async () => {
  fontScale(1.15);
  const { result } = await renderHook(() => useSideBySide());
  expect(result.current).toEqual({ row: undefined, words: undefined });
});

it('lets what follows the words move down with large text', async () => {
  fontScale(1.8);
  const { result } = await renderHook(() => useSideBySide('100%'));
  expect(result.current).toEqual({ row: { flexWrap: 'wrap' }, words: { minWidth: '100%' } });
});
