import { describe, expect, it } from 'vitest';
import { TestFailureRateDetector } from '../test-failure-rate-detector';
import type { ConfigurableTestTarget } from '../../../../infrastructure/configuration';
import {
  PipelineJobBuilder,
  PipelineRunBuilder,
  PipelineStepBuilder,
} from '../../../../test/domain/domain-builders';

const TARGET: ConfigurableTestTarget = { pipeline: '.github/workflows/ci.yml', job: 'test' };

describe('TestFailureRateDetector', () => {
  it('reports the failure rate for a failing step', () => {
    const detector = new TestFailureRateDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withNumber(2)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [runOne, runTwo] });

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(0);
    expect(report.matchPercent).toBe(100);
    expect(report.matched[0].item).toMatchObject({
      stepName: 'unit',
      runs: 2,
      successes: 1,
      failures: 1,
      failureRate: 0.5,
    });
    expect(report.summary).toMatchObject({
      overallFailureRate: 0.5,
      totalRuns: 2,
      totalFailures: 1,
      failingSteps: 1,
      passingSteps: 0,
    });
  });

  it('keeps a step with no failures as passing', () => {
    const detector = new TestFailureRateDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withNumber(2)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [runOne, runTwo] });

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
    expect(report.unmatched[0]).toMatchObject({ stepName: 'unit', failureRate: 0 });
    expect(report.summary).toMatchObject({ overallFailureRate: 0, totalFailures: 0 });
  });

  it('honors the minFailureRate threshold', () => {
    const detector = new TestFailureRateDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withNumber(2)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const strict = detector.detect({
      targets: [TARGET],
      runs: [runOne, runTwo],
      minFailureRate: 0.75,
    });
    const inclusive = detector.detect({
      targets: [TARGET],
      runs: [runOne, runTwo],
      minFailureRate: 0.5,
    });

    expect(strict.matchedCount).toBe(0);
    expect(inclusive.matchedCount).toBe(1);
  });

  it('does not assess a step seen in fewer than two runs by default', () => {
    const detector = new TestFailureRateDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [run] });

    expect(report.total).toBe(0);
    expect(Number.isNaN(report.summary?.overallFailureRate as number)).toBe(true);
  });

  it('computes the overall failure rate across assessed steps', () => {
    const detector = new TestFailureRateDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([
            new PipelineStepBuilder().withName('unit').withConclusion('success').build(),
            new PipelineStepBuilder().withName('lint').withConclusion('success').build(),
          ])
          .build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withNumber(2)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([
            new PipelineStepBuilder().withName('unit').withConclusion('failure').build(),
            new PipelineStepBuilder().withName('lint').withConclusion('success').build(),
          ])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [runOne, runTwo] });

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.summary).toMatchObject({
      overallFailureRate: 0.25,
      totalRuns: 4,
      totalFailures: 1,
    });
  });

  it('ignores runs from other workflow paths', () => {
    const detector = new TestFailureRateDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath('.github/workflows/other.yml')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [run] });

    expect(report.total).toBe(0);
  });

  it('labels the target with the configured kind in evidence', () => {
    const detector = new TestFailureRateDetector();
    const target: ConfigurableTestTarget = { ...TARGET, kind: 'integration' };
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(target.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(target.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withNumber(2)
      .withPath(target.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(target.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [target], runs: [runOne, runTwo] });

    expect(report.matched[0].item).toMatchObject({ jobName: 'test', kind: 'integration' });
    expect(report.matched[0].evidence.description).toBe(
      'integration (test) / unit failed 1 of 2 runs'
    );
  });
});
