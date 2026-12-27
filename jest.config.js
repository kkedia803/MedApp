module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // supabase/tests are pgTAP; the Edge Functions' own tests are Jest.
  testPathIgnorePatterns: ['/node_modules/', '/supabase/tests/'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Mapped, not mocked: expo-router's test helpers mock the library with its own mock,
    // which needs the native side and silently comes back empty. Two files, as that
    // mock of one requires the other.
    '^react-native-reanimated$': '<rootDir>/jest/reanimated.js',
    '^react-native-reanimated/mock$': '<rootDir>/jest/reanimated-mock.js',
  },
};
