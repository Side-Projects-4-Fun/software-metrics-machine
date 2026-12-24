import { describe, expect, it } from 'vitest';
import { OneToOneTestFilesDetector } from '../one-to-one-test-files-detector';

describe('OneToOneTestFilesDetector', () => {
  const detector = new OneToOneTestFilesDetector();

  it('reports the one-to-one proportion across languages and layouts', () => {
    const files = [
      'src/cart.ts',
      'src/cart.test.ts',
      'src/inventory.ts',
      'src/inventory.spec.ts',
      'src/checkout.ts',
      'src/checkout.test.ts',
      'src/checkout.spec.ts',
      'src/pricing.ts',
      'src/main/java/com/acme/App.java',
      'src/test/java/com/acme/AppTest.java',
      'src/service.py',
      'tests/test_service.py',
      'app/models/user.rb',
      'spec/models/user_spec.rb',
      'src/App.cs',
      'tests/AppTests.cs',
      'pkg/api.go',
      'pkg/api_test.go',
      'tests/test_orphan.py',
      'README.md',
      'package.json',
      'tests/fixtures/data.json',
      'src/logo.png',
    ];

    const report = detector.detect(files);

    expect(report.detectorId).toBe('code-one-to-one-test-files');
    expect(report.namespace).toBe('code');
    expect(report.total).toBe(9);
    expect(report.matchedCount).toBe(7);
    expect(report.unmatchedCount).toBe(2);
    expect(report.matchPercent).toBe(77.78);
    expect(report.matched[0].item).toEqual({
      productionFile: 'app/models/user.rb',
      testFiles: ['spec/models/user_spec.rb'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.matched[2].item).toEqual({
      productionFile: 'src/App.cs',
      testFiles: ['tests/AppTests.cs'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.matched[3].item).toEqual({
      productionFile: 'src/cart.ts',
      testFiles: ['src/cart.test.ts'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.matched[4].item).toEqual({
      productionFile: 'src/inventory.ts',
      testFiles: ['src/inventory.spec.ts'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.matched[5].item).toEqual({
      productionFile: 'src/main/java/com/acme/App.java',
      testFiles: ['src/test/java/com/acme/AppTest.java'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.matched[5].evidence.description).toBe(
      'src/main/java/com/acme/App.java is tested by exactly one test file: src/test/java/com/acme/AppTest.java'
    );
    expect(report.matched[6].item).toEqual({
      productionFile: 'src/service.py',
      testFiles: ['tests/test_service.py'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.unmatched[0]).toEqual({
      productionFile: 'src/checkout.ts',
      testFiles: ['src/checkout.spec.ts', 'src/checkout.test.ts'],
      testFileCount: 2,
      isOneToOne: false,
    });
    expect(report.unmatched[1]).toEqual({
      productionFile: 'src/pricing.ts',
      testFiles: [],
      testFileCount: 0,
      isOneToOne: false,
    });
    expect(report.summary).toEqual({
      totalProductionFiles: 9,
      totalTestFiles: 10,
      oneToOnePairs: 7,
      oneToOnePercent: 77.78,
      productionFilesWithoutTests: 1,
      productionFilesWithMultipleTests: 1,
      orphanTestFileCount: 1,
      orphanTestFiles: ['tests/test_orphan.py'],
      testFilesPerProductionFile: 1.11,
    });
  });

  it('matches by unique stem when the directory layout differs and leaves ambiguous stems unmatched', () => {
    const files = [
      'src/a/index.ts',
      'src/b/index.ts',
      'src/a/index.test.ts',
      'tests/index.test.ts',
      'src/utils/date.ts',
      'tests/date.test.ts',
    ];

    const report = detector.detect(files);

    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(2);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matched[0].item).toEqual({
      productionFile: 'src/a/index.ts',
      testFiles: ['src/a/index.test.ts'],
      testFileCount: 1,
      isOneToOne: true,
    });
    expect(report.matched[1].item.productionFile).toBe('src/utils/date.ts');
    expect(report.unmatched[0].productionFile).toBe('src/b/index.ts');
    expect(report.summary?.orphanTestFiles).toEqual(['tests/index.test.ts']);
  });

  it('counts feature files as orphan test files', () => {
    const report = detector.detect(['features/login.feature']);

    expect(report.total).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      totalProductionFiles: 0,
      totalTestFiles: 1,
      oneToOnePairs: 0,
      productionFilesWithoutTests: 0,
      productionFilesWithMultipleTests: 0,
      orphanTestFileCount: 1,
      orphanTestFiles: ['features/login.feature'],
      testFilesPerProductionFile: 0,
    });
  });

  it('returns an empty report when there are no source files', () => {
    const report = detector.detect(['README.md', 'package.json']);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      totalProductionFiles: 0,
      totalTestFiles: 0,
      orphanTestFileCount: 0,
      orphanTestFiles: [],
      testFilesPerProductionFile: 0,
    });
  });
});
