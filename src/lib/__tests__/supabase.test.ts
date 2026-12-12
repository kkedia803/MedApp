/* eslint-disable @typescript-eslint/no-require-imports -- modules are loaded after mocks */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function loadClient(supabaseUrl: string, supabasePublishableKey: string) {
  jest.doMock('../config', () => ({ config: { supabaseUrl, supabasePublishableKey } }));
  return require('../supabase') as typeof import('../supabase');
}

describe('supabase client', () => {
  beforeEach(() => jest.resetModules());

  it.each([
    ['', 'test-key'],
    ['http://127.0.0.1:54321', ''],
  ])('explains which env values are missing (url "%s", key "%s")', (url, key) => {
    expect(() => loadClient(url, key)).toThrow(/EXPO_PUBLIC_SUPABASE_URL.*\.env/);
  });

  it('creates a client when both values are set', () => {
    expect(loadClient('http://127.0.0.1:54321', 'test-key').supabase.auth).toBeDefined();
  });
});
