import { defineConfig } from 'cypress';

export default defineConfig({
  defaultBrowser: 'chrome-for-testing',
  e2e: {
    specPattern: 'cypress/e2e/**/*.cy.{js,jsx,ts,tsx}',
    supportFile: false,
    baseUrl: 'http://127.0.0.1:5180',
    viewportWidth: 1280,
    viewportHeight: 900,
    video: Boolean(process.env.CI),
    screenshotOnRunFailure: true,
    pageLoadTimeout: 120_000,
    defaultCommandTimeout: 10_000,
  },
});
