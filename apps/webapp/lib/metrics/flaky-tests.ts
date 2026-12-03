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
