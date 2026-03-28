const { defineConfig } = require('checkly');

module.exports = defineConfig({
  projectName: 'Auth 2FA Demo',
  logicalId: 'auth-2fa-demo',
  checks: {
    activated: true,
    privateLocations: ['demo'],
    browserChecks: {
      testMatch: './tests/**/*.spec.js',
    },
  },
});
