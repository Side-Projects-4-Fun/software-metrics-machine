import { describe, expect, it } from 'vitest';
import { FlakyTestDetector } from '../flaky-test-detector';
import type { ConfigurableTestTarget } from '../../../../infrastructure/configuration';
import {
  PipelineJobBuilder,
  PipelineRunBuilder,
  PipelineStepBuilder,
} from '../../../../test/domain/domain-builders';

const TARGET: ConfigurableTestTarget = { pipeline: '.github/workflows/ci.yml', job: 'test' };

describe('FlakyTestDetector', () => {
  it('classifies a step that passes and fails across runs as flaky', () => {
    const detector = new FlakyTestDetector();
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
      workflowPath: TARGET.pipeline,
      jobName: TARGET.job,
      stepName: 'unit',
      runs: 2,
      successes: 1,
      failures: 1,
    });
    expect(report.matched[0].evidence.details).toMatchObject({
      successes: 1,
      failures: 1,
      runs: 2,
    });
  });

  it('keeps an always-passing step stable', () => {
    const detector = new FlakyTestDetector();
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

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
    expect(report.unmatched[0]).toMatchObject({
      stepName: 'unit',
      runs: 2,
      successes: 2,
      failures: 0,
    });
  });

  it('does not assess a step seen in fewer than two runs by default', () => {
    const detector = new FlakyTestDetector();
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
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
  });

  it('honors a minRuns override', () => {
    const detector = new FlakyTestDetector();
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
    const runThree = new PipelineRunBuilder()
      .withId('run-3')
      .withNumber(3)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const runs = [runOne, runTwo, runThree];

    const defaultReport = detector.detect({ targets: [TARGET], runs });
    const strictReport = detector.detect({ targets: [TARGET], runs, minRuns: 4 });

    expect(defaultReport.total).toBe(1);
    expect(strictReport.total).toBe(0);
  });

  it('ignores runs from other workflow paths', () => {
    const detector = new FlakyTestDetector();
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

  it('ignores jobs that are not the configured job', () => {
    const detector = new FlakyTestDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName('build')
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [run] });

    expect(report.total).toBe(0);
  });

  it('computes the flaky share across assessed steps', () => {
    const detector = new FlakyTestDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([
            new PipelineStepBuilder().withName('flaky').withConclusion('success').build(),
            new PipelineStepBuilder().withName('stable-pass').withConclusion('success').build(),
            new PipelineStepBuilder().withName('stable-fail').withConclusion('failure').build(),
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
            new PipelineStepBuilder().withName('flaky').withConclusion('failure').build(),
            new PipelineStepBuilder().withName('stable-pass').withConclusion('success').build(),
            new PipelineStepBuilder().withName('stable-fail').withConclusion('failure').build(),
          ])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [runOne, runTwo] });

    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(2);
    expect(report.matchPercent).toBe(33.33);
    expect(report.matched[0].item.stepName).toBe('flaky');
  });

  it('filters runs by the date window', () => {
    const detector = new FlakyTestDetector();
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withPath(TARGET.pipeline)
      .withCompletedAt('2026-01-01T10:00:00.000Z')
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
      .withCompletedAt('2026-02-01T10:00:00.000Z')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({
      targets: [TARGET],
      runs: [runOne, runTwo],
      startDate: '2026-01-15',
    });

    expect(report.total).toBe(0);
  });

  it('flags a step that failed then passed on a rerun of the same commit', () => {
    const detector = new FlakyTestDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withRunAttempt(2)
      .withCommit('abc123')
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withId('job-attempt-1')
          .withName(TARGET.job)
          .withRunAttempt(1)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
        new PipelineJobBuilder()
          .withId('job-attempt-2')
          .withName(TARGET.job)
          .withRunAttempt(2)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [run] });

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item).toMatchObject({
      stepName: 'unit',
      rerunFlake: true,
      rerunTransition: { failedAttempt: 1, passedAttempt: 2 },
    });
    expect(report.matched[0].evidence.description).toContain(
      'failed on attempt 1 then passed on attempt 2 with the same commit'
    );
    expect(report.summary).toMatchObject({ flakySteps: 1, rerunFlakySteps: 1 });
  });

  it('does not label a cross-run pass/fail as a rerun flake', () => {
    const detector = new FlakyTestDetector();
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

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item.rerunFlake).toBe(false);
    expect(report.matched[0].item.rerunTransition).toBeUndefined();
    expect(report.summary).toMatchObject({ rerunFlakySteps: 0 });
  });

  it('does not flag a rerun that failed again', () => {
    const detector = new FlakyTestDetector();
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withNumber(1)
      .withRunAttempt(2)
      .withPath(TARGET.pipeline)
      .withJobs([
        new PipelineJobBuilder()
          .withId('job-attempt-1')
          .withName(TARGET.job)
          .withRunAttempt(1)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
        new PipelineJobBuilder()
          .withId('job-attempt-2')
          .withName(TARGET.job)
          .withRunAttempt(2)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();

    const report = detector.detect({ targets: [TARGET], runs: [run] });

    expect(report.matchedCount).toBe(0);
    expect(report.unmatched[0]).toMatchObject({
      stepName: 'unit',
      rerunFlake: false,
    });
  });

  it('labels the flaky step with the configured target kind', () => {
    const detector = new FlakyTestDetector();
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
