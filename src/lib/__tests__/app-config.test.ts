// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config file
const appConfig = require('../../../app.config.js');

const base = { config: { name: 'MedApp', android: { googleServicesFile: './google-services.json' } } };

afterEach(() => {
  delete process.env.GOOGLE_SERVICES_JSON;
});

it('uses the local Firebase file', () => {
  expect(appConfig(base).android.googleServicesFile).toBe('./google-services.json');
});

it('uses the file EAS Build provides', () => {
  process.env.GOOGLE_SERVICES_JSON = '/build/google-services.json';

  expect(appConfig(base)).toEqual({
    name: 'MedApp',
    android: { googleServicesFile: '/build/google-services.json' },
  });
});
