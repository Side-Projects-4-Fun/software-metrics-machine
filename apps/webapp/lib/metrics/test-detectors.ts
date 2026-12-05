export interface FlakyTestExecution {
  workflowPath: string;
  jobName: string;
  stepName: string;
  conclusion: string;
  runId: string;
  runNumber: number;
  runAttempt: number;
  completedAt?: string;
}

export interface FlakyTestStep {
  workflowPath: string;
  jobName: string;
  stepName: string;
  runs: number;
  successes: number;
  failures: number;
  flakeRate: number;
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
    stableSteps: number;
    minRuns: number;
  };
}

export interface TestFailureRateStep {
  workflowPath: string;
  jobName: string;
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
  runs: number;
  totalMinutes: number;
  averageMinutes: number;
  medianMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  latestMinutes: number;
  latestCompletedAt?: string;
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
