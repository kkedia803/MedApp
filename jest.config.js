module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '/supabase/'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
