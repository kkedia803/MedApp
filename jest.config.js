module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // supabase/tests are pgTAP; the Edge Functions' own tests are Jest.
  testPathIgnorePatterns: ['/node_modules/', '/supabase/tests/'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
