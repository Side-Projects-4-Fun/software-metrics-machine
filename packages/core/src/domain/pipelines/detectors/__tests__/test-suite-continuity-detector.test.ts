import { describe, expect, it } from 'vitest';
import type { ConfigurableTestTarget } from '../../../../infrastructure/configuration';
import { TestSuiteContinuityDetector } from '../test-suite-continuity-detector';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../../../test/domain/domain-builders';

const PIPELINE = '.github/workflows/ci.yml';

describe('TestSuiteContinuityDetector', () => {
  const detector = new TestSuiteContinuityDetector();

  it('marks a target continuous when its job runs in every matching workflow run', () => {
    const target: ConfigurableTestTarget = { pipeline: PIPELINE, job: 'test', kind: 'unit' };
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder().withName('build').build(),
        new PipelineJobBuilder().withName('test').build(),
      ])
      .build();
    const otherWorkflowRun = new PipelineRunBuilder()
      .withId('run-3')
      .withPath('.github/workflows/deploy.yml')
      .withJobs([new PipelineJobBuilder().withName('deploy').build()])
      .build();

    const report = detector.detect({
      targets: [target],
      runs: [runOne, runTwo, otherWorkflowRun],
    });

    expect(report.detectorId).toBe('pl-test-suite-continuity');
    expect(report.namespace).toBe('pl');
    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(0);
    expect(report.matchPercent).toBe(100);
    expect(report.matched[0].item).toEqual({
      workflowPath: PIPELINE,
      jobName: 'test',
      kind: 'unit',
      runs: 2,
      runsWithJob: 2,
      runCoverage: 1,
      missingRuns: 0,
      hasRuns: true,
      isContinuous: true,
    });
    expect(report.matched[0].evidence.description).toBe(
      'unit (test) ran in 2 of 2 matching runs (100.00%)'
    );
    expect(report.matched[0].evidence.details).toEqual({
      workflowPath: PIPELINE,
      jobName: 'test',
      kind: 'unit',
      runs: 2,
      runsWithJob: 2,
      runCoverage: 1,
      missingRuns: 0,
    });
    expect(report.summary).toEqual({
      totalTargets: 1,
      continuousTargets: 1,
      nonContinuousTargets: 0,
      targetsWithoutRuns: 0,
      totalWorkflowRuns: 2,
      minCoverage: 1,
    });
  });

  it('marks a target unmatched when the job is missing from some matching runs', () => {
    const target: ConfigurableTestTarget = {
      pipeline: PIPELINE,
      job: 'test',
      kind: 'integration',
    };
    const runWithJob = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();
    const runWithoutJob = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('build').build()])
      .build();

    const report = detector.detect({
      targets: [target],
      runs: [runWithJob, runWithoutJob],
    });

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
    expect(report.unmatched[0]).toEqual({
      workflowPath: PIPELINE,
      jobName: 'test',
      kind: 'integration',
      runs: 2,
      runsWithJob: 1,
      runCoverage: 0.5,
      missingRuns: 1,
      hasRuns: true,
      isContinuous: false,
    });
    expect(report.summary).toEqual({
      totalTargets: 1,
      continuousTargets: 0,
      nonContinuousTargets: 1,
      targetsWithoutRuns: 0,
      totalWorkflowRuns: 2,
      minCoverage: 1,
    });
  });

  it('marks a target unmatched and counts it when there are no matching runs', () => {
    const target = { pipeline: PIPELINE, job: 'test' };
    const otherWorkflowRun = new PipelineRunBuilder()
      .withId('run-1')
      .withPath('.github/workflows/deploy.yml')
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();

    const report = detector.detect({
      targets: [target],
      runs: [otherWorkflowRun],
    });

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
    expect(report.unmatched[0]).toEqual({
      workflowPath: PIPELINE,
      jobName: 'test',
      kind: undefined,
      runs: 0,
      runsWithJob: 0,
      runCoverage: 0,
      missingRuns: 0,
      hasRuns: false,
      isContinuous: false,
    });
    expect(report.summary).toMatchObject({
      totalTargets: 1,
      continuousTargets: 0,
      nonContinuousTargets: 1,
      targetsWithoutRuns: 1,
      totalWorkflowRuns: 0,
      minCoverage: 1,
    });
  });

  it('honors a minCoverage threshold below 1', () => {
    const target: ConfigurableTestTarget = { pipeline: PIPELINE, job: 'test', kind: 'smoke' };
    const runWithJob = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();
    const runWithoutJob = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([])
      .build();

    const report = detector.detect({
      targets: [target],
      runs: [runWithJob, runWithoutJob],
      minCoverage: 0.5,
    });

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item).toMatchObject({
      jobName: 'test',
      kind: 'smoke',
      runCoverage: 0.5,
      isContinuous: true,
    });
    expect(report.summary).toMatchObject({
      continuousTargets: 1,
      minCoverage: 0.5,
    });
  });

  it('evaluates multiple targets and de-duplicates matching workflow runs in the summary', () => {
    const targets: ConfigurableTestTarget[] = [
      { pipeline: PIPELINE, job: 'test', kind: 'unit' },
      { pipeline: PIPELINE, job: 'accessibility', kind: 'accessibility' },
    ];
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder().withName('test').build(),
        new PipelineJobBuilder().withName('accessibility').build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();

    const report = detector.detect({ targets, runs: [runOne, runTwo] });

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.matched[0].item).toMatchObject({
      jobName: 'test',
      kind: 'unit',
      runs: 2,
      runsWithJob: 2,
      runCoverage: 1,
      isContinuous: true,
    });
    expect(report.unmatched[0]).toMatchObject({
      jobName: 'accessibility',
      kind: 'accessibility',
      runs: 2,
      runsWithJob: 1,
      runCoverage: 0.5,
      missingRuns: 1,
      hasRuns: true,
      isContinuous: false,
    });
    expect(report.summary).toEqual({
      totalTargets: 2,
      continuousTargets: 1,
      nonContinuousTargets: 1,
      targetsWithoutRuns: 0,
      totalWorkflowRuns: 2,
      minCoverage: 1,
    });
  });

  it('returns an empty report when no test targets are configured', () => {
    const report = detector.detect({ targets: [], runs: [] });

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toEqual({
      totalTargets: 0,
      continuousTargets: 0,
      nonContinuousTargets: 0,
      targetsWithoutRuns: 0,
      totalWorkflowRuns: 0,
      minCoverage: 1,
    });
  });
});
