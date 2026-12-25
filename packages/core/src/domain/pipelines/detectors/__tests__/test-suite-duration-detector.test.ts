import { describe, expect, it } from 'vitest';
import { TestSuiteDurationDetector } from '../test-suite-duration-detector';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../../../test/domain/domain-builders';

const PIPELINE = '.github/workflows/ci.yml';

describe('TestSuiteDurationDetector', () => {
  it('measures the job duration per configured suite', () => {
    const detector = new TestSuiteDurationDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-01T10:00:00Z')
          .withCompletedAt('2026-01-01T10:10:00Z')
          .build(),
        new PipelineJobBuilder()
          .withName('ui')
          .withStartedAt('2026-01-01T10:10:00Z')
          .withCompletedAt('2026-01-01T10:30:00Z')
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [
        { pipeline: PIPELINE, job: 'unit' },
        { pipeline: PIPELINE, job: 'ui' },
      ],
      runs: [run],
    });

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(2);
    expect(report.matched[0].item).toMatchObject({
      jobName: 'unit',
      runs: 1,
      averageMinutes: 10,
      latestMinutes: 10,
    });
    expect(report.matched[1].item).toMatchObject({
      jobName: 'ui',
      runs: 1,
      averageMinutes: 20,
      latestMinutes: 20,
    });
  });

  it('aggregates duration statistics across runs', () => {
    const detector = new TestSuiteDurationDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-01T10:00:00Z')
          .withCompletedAt('2026-01-01T10:10:00Z')
          .build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withNumber(2)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-02T10:00:00Z')
          .withCompletedAt('2026-01-02T10:20:00Z')
          .build(),
      ])
      .build();
    const runThree = new PipelineRunBuilder()
      .withId('run-3')
      .withNumber(3)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-03T10:00:00Z')
          .withCompletedAt('2026-01-03T10:30:00Z')
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [{ pipeline: PIPELINE, job: 'unit' }],
      runs: [runOne, runTwo, runThree],
    });

    expect(report.matched[0].item).toMatchObject({
      jobName: 'unit',
      runs: 3,
      totalMinutes: 60,
      averageMinutes: 20,
      medianMinutes: 20,
      minMinutes: 10,
      maxMinutes: 30,
      latestMinutes: 30,
    });
    expect(report.summary).toMatchObject({
      measuredSuites: 1,
      missingSuites: 0,
      totalSuites: 1,
      totalRuns: 3,
    });
  });

  it('reports suites without job timestamps as missing', () => {
    const detector = new TestSuiteDurationDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-01T10:00:00Z')
          .withCompletedAt('2026-01-01T10:10:00Z')
          .build(),
        new PipelineJobBuilder()
          .withName('ui')
          .withStartedAt('2026-01-01T10:10:00Z')
          .withCompletedAt(undefined)
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [
        { pipeline: PIPELINE, job: 'unit' },
        { pipeline: PIPELINE, job: 'ui' },
      ],
      runs: [run],
    });

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.unmatched[0]).toMatchObject({ jobName: 'ui', runs: 0 });
  });

  it('ignores runs from other workflow paths', () => {
    const detector = new TestSuiteDurationDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath('.github/workflows/other.yml')
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-01T10:00:00Z')
          .withCompletedAt('2026-01-01T10:10:00Z')
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [{ pipeline: PIPELINE, job: 'unit' }],
      runs: [run],
    });

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
  });

  it('honors the minRuns option', () => {
    const detector = new TestSuiteDurationDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-01T10:00:00Z')
          .withCompletedAt('2026-01-01T10:10:00Z')
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [{ pipeline: PIPELINE, job: 'unit' }],
      runs: [run],
      minRuns: 2,
    });

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
  });

  it('returns an empty report when no targets are configured', () => {
    const detector = new TestSuiteDurationDetector();

    const report = detector.detect({ targets: [], runs: [] });

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
  });

  it('reports the configured kind alongside the job name', () => {
    const detector = new TestSuiteDurationDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder()
          .withName('unit')
          .withStartedAt('2026-01-01T10:00:00Z')
          .withCompletedAt('2026-01-01T10:10:00Z')
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [{ pipeline: PIPELINE, job: 'unit', kind: 'integration' }],
      runs: [run],
    });

    expect(report.matched[0].item).toMatchObject({ jobName: 'unit', kind: 'integration' });
    expect(report.matched[0].evidence.description).toBe(
      'integration (unit) averaged 10.00 minutes across 1 runs'
    );
  });
});
