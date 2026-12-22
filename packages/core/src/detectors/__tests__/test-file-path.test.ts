import { describe, expect, it } from 'vitest';
import { isTestFilePath } from '../test-file-path';

describe('isTestFilePath', () => {
  const testPaths = [
    'src/app.test.ts',
    'src/app.spec.tsx',
    'src/app.test.mjs',
    'src/app.test-d.ts',
    'src/app.cy.ts',
    'src/__tests__/utils.ts',
    'tests/test_service.py',
    'src/test_helpers.py',
    'pkg/service_test.py',
    'pkg/api_test.go',
    'spec/models/user_spec.rb',
    'src/foo_test.rs',
    'src/test/java/com/acme/AppTest.java',
    'src/main/kotlin/AppTest.kt',
    'tests/AppTests.cs',
    'features/login.feature',
    'scripts/test_sync.sh',
    'cypress/e2e/login.cy.ts',
    'src/__snapshots__/app.test.tsx.snap',
    'src\\__tests__\\app.ts',
    './src/app.spec.js',
  ];

  const productionPaths = [
    'src/app.ts',
    'src/latest.java',
    'src/testing/not-a-test.ts',
    'src/contest.js',
    'src/user_spec.js',
    'README.md',
    '',
    undefined,
    'src/testimonials/page.tsx',
    'src/builder.ts',
    'docs/tests.md',
    'test-results/report.json',
  ];

  it.each(testPaths)('classifies %s as a test file', (filePath) => {
    expect(isTestFilePath(filePath)).toBe(true);
  });

  it.each(productionPaths)('classifies %s as a non-test file', (filePath) => {
    expect(isTestFilePath(filePath)).toBe(false);
  });
});
