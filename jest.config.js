module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  testPathIgnorePatterns: ['/node_modules/', '/supabase/'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
