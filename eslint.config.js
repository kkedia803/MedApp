const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  globalIgnores(['dist/*', '.expo/*', 'supabase/*']),
  { files: ['jest.setup.js'], languageOptions: { globals: { jest: 'readonly' } } },
]);
