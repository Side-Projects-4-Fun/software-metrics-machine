export const TEST_TARGET_KINDS = [
  'unit',
  'integration',
  'e2e',
  'acceptance',
  'functional',
  'component',
  'contract',
  'regression',
  'smoke',
  'performance',
  'accessibility',
] as const;

export type TestTargetKind = (typeof TEST_TARGET_KINDS)[number];

export function formatTargetLabel(kind: TestTargetKind | undefined, jobName: string): string {
  return kind ? `${kind} (${jobName})` : jobName;
}

export interface FlakyTestExecution {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  stepName: string;
  conclusion: string;
  runId: string;
  runNumber: number;
  runAttempt: number;
  commit?: string;
  completedAt?: string;
}

export interface RerunTransition {
  failedAttempt: number;
  passedAttempt: number;
}

export interface FlakyTestStep {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  stepName: string;
  runs: number;
  successes: number;
  failures: number;
  flakeRate: number;
  rerunFlake: boolean;
  rerunTransition?: RerunTransition;
  outcomes: string[];
  history: FlakyTestExecution[];
}

export interface FlakyTestDetectionReport {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: FlakyTestStep;
    evidence: {
      description: string;
      details?: Record<string, unknown>;
    };
  }>;
  unmatched: FlakyTestStep[];
  summary?: {
    flakySteps: number;
    rerunFlakySteps?: number;
    stableSteps: number;
    minRuns: number;
  };
}

export interface TestFailureRateStep {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  stepName: string;
  runs: number;
  successes: number;
  failures: number;
  failureRate: number;
  outcomes: string[];
  history: FlakyTestExecution[];
}

export interface TestFailureRateDetectionReport {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: TestFailureRateStep;
    evidence: {
      description: string;
      details?: Record<string, unknown>;
    };
  }>;
  unmatched: TestFailureRateStep[];
  summary?: {
    overallFailureRate: number;
    totalRuns: number;
    totalFailures: number;
    failingSteps: number;
    passingSteps: number;
    minRuns: number;
    minFailureRate: number;
  };
}

export interface TestSuiteDuration {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  runs: number;
  totalMinutes: number;
  averageMinutes: number;
  medianMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  latestMinutes: number;
  latestCompletedAt?: string;
}

export interface TestSuiteContinuityTarget {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  runs: number;
  runsWithJob: number;
  runCoverage: number;
  missingRuns: number;
  hasRuns: boolean;
  isContinuous: boolean;
}

export interface TestSuiteContinuityDetectionReport {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: TestSuiteContinuityTarget;
    evidence: {
      description: string;
      details?: Record<string, unknown>;
    };
  }>;
  unmatched: TestSuiteContinuityTarget[];
  summary?: {
    totalTargets: number;
    continuousTargets: number;
    nonContinuousTargets: number;
    targetsWithoutRuns: number;
    totalWorkflowRuns: number;
    minCoverage: number;
  };
}

export interface TestSuiteDurationDetectionReport {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: TestSuiteDuration;
    evidence: {
      description: string;
      details?: Record<string, unknown>;
    };
  }>;
  unmatched: TestSuiteDuration[];
  summary?: {
    measuredSuites: number;
    missingSuites: number;
    totalSuites: number;
    totalRuns: number;
  };
}
