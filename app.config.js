// Adds to app.json what depends on where the build runs. Git ignores
// google-services.json, so EAS Build gets it as a file variable holding its path.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON || config.android?.googleServicesFile,
  },
});
