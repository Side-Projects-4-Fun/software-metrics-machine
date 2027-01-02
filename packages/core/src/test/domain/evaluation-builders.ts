import type { CodeDashboardData } from '../../domain/code/code-evaluation-types';
import type { SonarqubeDashboardData } from '../../domain/code/sonarqube/sonarqube-evaluation-types';
import type { ArchitectureDashboardData } from '../../domain/architecture/architecture-evaluation-types';
import type { ArchitectureSnapshot, ArchitectureView } from '../../domain/architecture/types';
import type {
  PipelineDashboard,
  PipelineDashboardJobsSummaryItem,
  PipelineDashboardJobsTimeItem,
  PipelineDashboardRunsDurationItem,
  PipelineDashboardSummary,
} from '../../domain/pipelines/pipeline-types';
import type { PipelineRun } from '../../domain/pipelines/pipeline-types';
import { PipelineJobBuilder, PipelineRunBuilder } from './domain-builders';
import type {
  ChangeRequestDashboardData,
  ChangeRequestOpenTimeItem,
} from '../../domain/change-requests/change-request-evaluation-types';
import type { ChangeRequestDescriptionQuality } from '../../domain/change-requests/change-request-description-types';
import type {
  ChangeRequestSummary,
  CommentAuthor,
  FirstCommentMetric,
} from '../../domain/change-requests/change-request-types';

export class CodeDashboardDataBuilder {
  private data: CodeDashboardData = {
    entityChurn: [
      { entity: 'src/main.ts', added: 200, deleted: 50, commits: 15 },
      { entity: 'src/utils.ts', added: 30, deleted: 20, commits: 5 },
      { entity: 'src/legacy.ts', added: 10, deleted: 5, commits: 3 },
    ],
    coupling: [
      { entity: 'src/auth.ts', coupled: 'src/db.ts', degree: 85, averageRevs: 20 },
      { entity: 'src/api.ts', coupled: 'src/cache.ts', degree: 60, averageRevs: 15 },
      { entity: 'src/handler.ts', coupled: 'src/router.ts', degree: 55, averageRevs: 8 },
      { entity: 'src/middleware.ts', coupled: 'src/logger.ts', degree: 55, averageRevs: 5 },
      { entity: 'src/config.ts', coupled: 'src/env.ts', degree: 55, averageRevs: 4 },
      { entity: 'src/format.ts', coupled: 'src/types.ts', degree: 55, averageRevs: 3 },
      { entity: 'src/helper.ts', coupled: 'src/types.ts', degree: 30, averageRevs: 2 },
    ],
    entityEffort: [
      { entity: 'src/main.ts', 'total-revs': 15 },
      { entity: 'src/utils.ts', 'total-revs': 5 },
    ],
    codeChurn: [
      { date: '2025-01-01', added: 100, deleted: 20, commits: 5 },
      { date: '2025-01-02', added: 50, deleted: 30, commits: 3 },
    ],
    entityOwnership: [
      { entity: 'src/main.ts', author: 'alice', added: 180, deleted: 40 },
      { entity: 'src/main.ts', author: 'bob', added: 20, deleted: 10 },
      { entity: 'src/utils.ts', author: 'alice', added: 20, deleted: 10 },
      { entity: 'src/utils.ts', author: 'charlie', added: 10, deleted: 10 },
      { entity: 'src/legacy.ts', author: 'alice', added: 5, deleted: 3 },
      { entity: 'src/legacy.ts', author: 'dave', added: 5, deleted: 2 },
    ],
    pairing: {
      pairingIndexPercentage: 25,
      totalAnalyzedCommits: 100,
      pairedCommits: 25,
      topPairs: [
        { author: 'alice', coAuthor: 'bob', pairedCommits: 15 },
        { author: 'charlie', coAuthor: 'dave', pairedCommits: 5 },
      ],
    },
    bigOFiles: [
      { filePath: 'src/sort.ts', classification: 'Polynomial', score: 8, needsHelp: true },
      { filePath: 'src/search.ts', classification: 'Logarithmic', score: 2, needsHelp: false },
    ],
    crapMetrics: [
      { name: 'src/main.ts', complexity: 45, coverage: 20, crap: 35 },
      { name: 'src/utils.ts', complexity: 10, coverage: 80, crap: 5 },
    ],
  };

  withEmpty(): this {
    this.data = {
      entityChurn: [],
      coupling: [],
      entityEffort: [],
      codeChurn: [],
      entityOwnership: [],
      pairing: {
        pairingIndexPercentage: 0,
        totalAnalyzedCommits: 0,
        pairedCommits: 0,
        topPairs: [],
      },
      bigOFiles: [],
      crapMetrics: [],
    };
    return this;
  }

  build(): CodeDashboardData {
    return structuredClone(this.data);
  }
}

export class SonarqubeDashboardDataBuilder {
  private data: SonarqubeDashboardData = {
    quality: {
      reliabilityRating: 2,
      securityRating: 1,
      maintainabilityRating: 3,
      duplicationDensity: 7,
    },
    componentTree: [
      {
        key: 'src/main.ts',
        name: 'src/main.ts',
        complexity: 25,
        cognitiveComplexity: 15,
        ncloc: 200,
        coverage: 45,
        maintainabilityRating: 3,
      },
      {
        key: 'src/utils.ts',
        name: 'src/utils.ts',
        complexity: 5,
        cognitiveComplexity: 3,
        ncloc: 80,
        coverage: 90,
        maintainabilityRating: 1,
      },
    ],
  };

  withEmpty(): this {
    this.data = { quality: null, componentTree: [] };
    return this;
  }

  build(): SonarqubeDashboardData {
    return structuredClone(this.data);
  }
}

export class ArchitectureDashboardDataBuilder {
  private data: ArchitectureDashboardData = {
    snapshotId: 'snap-1',
    generatedAt: '2025-01-01T00:00:00.000Z',
    commitCount: 42,
    view: {
      level: 'container',
      title: 'Container View',
      nodes: [
        { id: 'c:api', kind: 'container', name: 'API', technology: 'NestJS' },
        { id: 'c:web', kind: 'container', name: 'Web App', technology: 'Next.js' },
        { id: 'c:db', kind: 'container', name: 'Database' },
        { id: 'c:worker', kind: 'container', name: 'Worker', technology: 'BullMQ' },
        { id: 'p:dev', kind: 'person', name: 'Developer' },
        { id: 's:github', kind: 'system', name: 'GitHub' },
      ],
      edges: [
        { id: 'e1', source: 'c:web', target: 'c:api', confidence: 0.9 },
        { id: 'e2', source: 'c:api', target: 'c:db', confidence: 0.8 },
        { id: 'e3', source: 'c:api', target: 'c:worker', confidence: 0.7 },
        { id: 'e4', source: 'c:web', target: 'c:db', confidence: 0.3 },
        { id: 'e5', source: 'p:dev', target: 'c:web', confidence: 1.0 },
        { id: 'e6', source: 'c:api', target: 's:github', confidence: 0.6 },
      ],
    },
  };

  withEmpty(): this {
    this.data = {
      snapshotId: 'snap-1',
      generatedAt: '2025-01-01T00:00:00.000Z',
      commitCount: 0,
      view: { level: 'container', title: 'Empty', nodes: [], edges: [] },
    };
    return this;
  }

  build(): ArchitectureDashboardData {
    return structuredClone(this.data);
  }
}

export class ArchitectureViewBuilder {
  private data: ArchitectureView = {
    id: 'view-1',
    level: 'container',
    title: 'Container View',
    nodes: [
      { id: 'c:api', kind: 'container', name: 'API', technology: 'NestJS' },
      { id: 'c:web', kind: 'container', name: 'Web App', technology: 'Next.js' },
      { id: 'c:db', kind: 'container', name: 'Database' },
      { id: 'p:dev', kind: 'person', name: 'Developer' },
      { id: 's:sys', kind: 'system', name: 'GitHub' },
    ],
    edges: [
      { id: 'e1', source: 'c:web', target: 'c:api', kind: 'uses', confidence: 0.9 },
      { id: 'e2', source: 'c:api', target: 'c:db', kind: 'uses', confidence: 0.8 },
      { id: 'e3', source: 'p:dev', target: 'c:web', kind: 'uses', confidence: 1.0 },
    ],
  };

  build(): ArchitectureView {
    return structuredClone(this.data);
  }
}

export class ArchitectureSnapshotBuilder {
  private data: ArchitectureSnapshot = {
    snapshotId: 'snap-1',
    generatedAt: '2025-01-01T00:00:00.000Z',
    project: 'test/project',
    commitCount: 42,
    views: [new ArchitectureViewBuilder().build()],
  };

  build(): ArchitectureSnapshot {
    return structuredClone(this.data);
  }
}

export class PipelineDashboardSummaryBuilder {
  private data: PipelineDashboardSummary = {
    total_runs: 100,
    first_run: null,
    last_run: null,
    in_progress: 0,
    queued: 0,
    successful_runs: 90,
    failed_runs: 8,
    cancelled_runs: 1,
    skipped_runs: 1,
    timed_out_runs: 0,
    success_rate: 90,
    value: 12.5,
    method: 'average',
  };

  withTotalRuns(totalRuns: number): this {
    this.data.total_runs = totalRuns;
    return this;
  }

  withSuccessfulRuns(successfulRuns: number): this {
    this.data.successful_runs = successfulRuns;
    return this;
  }

  withFailedRuns(failedRuns: number): this {
    this.data.failed_runs = failedRuns;
    return this;
  }

  withCancelledRuns(cancelledRuns: number): this {
    this.data.cancelled_runs = cancelledRuns;
    return this;
  }

  withSkippedRuns(skippedRuns: number): this {
    this.data.skipped_runs = skippedRuns;
    return this;
  }

  withTimedOutRuns(timedOutRuns: number): this {
    this.data.timed_out_runs = timedOutRuns;
    return this;
  }

  withSuccessRate(successRate: number): this {
    this.data.success_rate = successRate;
    return this;
  }

  withValue(value: number): this {
    this.data.value = value;
    return this;
  }

  withMethod(method: PipelineDashboardSummary['method']): this {
    this.data.method = method;
    return this;
  }

  withEmpty(): this {
    this.data = {
      ...this.data,
      total_runs: 0,
      successful_runs: 0,
      failed_runs: 0,
      cancelled_runs: 0,
      skipped_runs: 0,
      timed_out_runs: 0,
      success_rate: 0,
      value: 0,
      method: 'average',
    };
    return this;
  }

  build(): PipelineDashboardSummary {
    return structuredClone(this.data);
  }
}

export class PipelineDashboardBuilder {
  private data: PipelineDashboard = {
    summary: new PipelineDashboardSummaryBuilder().build(),
    jobs_by_status: [
      { Status: 'success', Count: 90 },
      { Status: 'failure', Count: 8 },
      { Status: 'cancelled', Count: 2 },
    ],
    runs_duration: [
      {
        workflow: 'build.yml',
        value: 8,
        method: 'average',
        min_duration: 2,
        max_duration: 30,
        total_runs: 40,
      },
      {
        workflow: 'test.yml',
        value: 15,
        method: 'average',
        min_duration: 5,
        max_duration: 45,
        total_runs: 35,
      },
      {
        workflow: 'deploy.yml',
        value: 3,
        method: 'average',
        min_duration: 1,
        max_duration: 8,
        total_runs: 25,
      },
    ],
    runs_by: [],
    jobs_time: [
      {
        job_name: 'slow-build',
        workflow_name: 'build.yml',
        value: 40,
        method: 'average',
        count: 40,
      },
      { job_name: 'lint', workflow_name: 'build.yml', value: 3, method: 'average', count: 40 },
      { job_name: 'unit-test', workflow_name: 'test.yml', value: 15, method: 'average', count: 35 },
      {
        job_name: 'integration-test',
        workflow_name: 'test.yml',
        value: 25,
        method: 'average',
        count: 35,
      },
      { job_name: 'deploy', workflow_name: 'deploy.yml', value: 2, method: 'average', count: 25 },
    ],
    jobs_time_by_day: [],
    jobs_duration_by_workflow: [
      { workflow: 'build.yml', jobs: { 'slow-build': 40, lint: 3 } },
      { workflow: 'test.yml', jobs: { 'unit-test': 15, 'integration-test': 25 } },
    ],
    jobs_summary: [
      {
        workflow_name: 'build.yml',
        job_name: 'slow-build',
        total_runs: 40,
        value: 40,
        method: 'average',
        success_count: 32,
        failure_count: 6,
        success_rate: 80,
        failure_rate: 15,
        rerun_count: 5,
      },
      {
        workflow_name: 'test.yml',
        job_name: 'unit-test',
        total_runs: 35,
        value: 15,
        method: 'average',
        success_count: 33,
        failure_count: 2,
        success_rate: 94.29,
        failure_rate: 5.71,
        rerun_count: 1,
      },
      {
        workflow_name: 'test.yml',
        job_name: 'integration-test',
        total_runs: 35,
        value: 25,
        method: 'average',
        success_count: 30,
        failure_count: 4,
        success_rate: 85.71,
        failure_rate: 11.43,
        rerun_count: 3,
      },
    ],
    jobs_reruns_by_day: [],
    job_steps_time: [],
    job_steps_time_by_day: [],
  };

  withSummary(summary: PipelineDashboardSummary): this {
    this.data.summary = summary;
    return this;
  }

  withJobsByStatus(items: PipelineDashboard['jobs_by_status']): this {
    this.data.jobs_by_status = [...items];
    return this;
  }

  withRunsDuration(items: PipelineDashboardRunsDurationItem[]): this {
    this.data.runs_duration = [...items];
    return this;
  }

  withRunsBy(items: PipelineDashboard['runs_by']): this {
    this.data.runs_by = [...items];
    return this;
  }

  withJobsTime(items: PipelineDashboardJobsTimeItem[]): this {
    this.data.jobs_time = [...items];
    return this;
  }

  withJobsDurationByWorkflow(items: PipelineDashboard['jobs_duration_by_workflow']): this {
    this.data.jobs_duration_by_workflow = items;
    return this;
  }

  withJobsSummary(items: PipelineDashboardJobsSummaryItem[]): this {
    this.data.jobs_summary = [...items];
    return this;
  }

  withEmpty(): this {
    this.data = {
      ...this.data,
      summary: new PipelineDashboardSummaryBuilder().withEmpty().build(),
      jobs_by_status: [],
      runs_duration: [],
      runs_by: [],
      jobs_time: [],
      jobs_time_by_day: [],
      jobs_duration_by_workflow: [],
      jobs_summary: [],
      jobs_reruns_by_day: [],
      job_steps_time: [],
      job_steps_time_by_day: [],
    };
    return this;
  }

  build(): PipelineDashboard {
    return structuredClone(this.data);
  }
}

export type PipelineDeploymentScenario = {
  id: string;
  number: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  path: string;
  jobId: string;
  jobName: string;
  jobStartedAt: string;
  jobCompletedAt?: string;
};

export class PipelineDeploymentRunBuilder {
  private scenario: PipelineDeploymentScenario = {
    id: 'deploy-1',
    number: 1,
    name: 'Release',
    createdAt: '2025-01-01T08:00:00Z',
    updatedAt: '2025-01-01T08:15:00Z',
    path: '.github/workflows/release.yml',
    jobId: 'job-1',
    jobName: 'deploy-production',
    jobStartedAt: '2025-01-01T08:05:00Z',
    jobCompletedAt: '2025-01-01T08:15:00Z',
  };

  withDeployment(scenario: Partial<PipelineDeploymentScenario>): this {
    this.scenario = { ...this.scenario, ...scenario };
    return this;
  }

  build(): PipelineRun {
    const jobs =
      this.scenario.jobId && this.scenario.jobName
        ? [
            new PipelineJobBuilder()
              .withId(this.scenario.jobId)
              .withName(this.scenario.jobName)
              .withStatus('completed')
              .withConclusion('success')
              .withStartedAt(this.scenario.jobStartedAt)
              .withCompletedAt(this.scenario.jobCompletedAt)
              .build(),
          ]
        : [];

    return new PipelineRunBuilder()
      .withId(this.scenario.id)
      .withNumber(this.scenario.number)
      .withName(this.scenario.name)
      .withStatus('completed')
      .withConclusion('success')
      .withCreatedAt(this.scenario.createdAt)
      .withUpdatedAt(this.scenario.updatedAt)
      .withBranch('main')
      .withPath(this.scenario.path)
      .withJobs(jobs)
      .build();
  }
}

export class ChangeRequestSummaryBuilder {
  private data: ChangeRequestSummary = {
    total_change_requests: 50,
    merged_change_requests: 40,
    closed_change_requests: 5,
    change_requests_without_conclusion: 3,
    open_change_requests: 2,
    comments_per_change_request: 3.2,
    unique_authors: 8,
    unique_labels: 5,
    labels: [],
    first_change_request: null,
    last_change_request: null,
    top_themes: [],
    most_commented_change_request: null,
    most_commented_change_requests: [],
    top_commenter: null,
    time_to_first_comment_hours: {
      average: 4.5,
      median: 3,
      min: 0.5,
      max: 24,
      change_requests_with_comment: 45,
      change_requests_without_comment: 5,
    },
  };

  withTotalChangeRequests(totalChangeRequests: number): this {
    this.data.total_change_requests = totalChangeRequests;
    return this;
  }

  withCommentsPerChangeRequest(commentsPerChangeRequest: number): this {
    this.data.comments_per_change_request = commentsPerChangeRequest;
    return this;
  }

  build(): ChangeRequestSummary {
    return structuredClone(this.data);
  }
}

export class ChangeRequestDashboardDataBuilder {
  private data: ChangeRequestDashboardData = {
    summary: {
      total_change_requests: 50,
      merged_change_requests: 40,
      closed_change_requests: 5,
      change_requests_without_conclusion: 3,
      open_change_requests: 2,
      comments_per_change_request: 3.2,
      unique_authors: 8,
      unique_labels: 5,
      labels: [],
      first_change_request: null,
      last_change_request: null,
      top_themes: [],
      most_commented_change_request: null,
      most_commented_change_requests: [],
      top_commenter: null,
      time_to_first_comment_hours: {
        average: 4.5,
        median: 3,
        min: 0.5,
        max: 24,
        change_requests_with_comment: 45,
        change_requests_without_comment: 5,
      },
    },
    reviewTime: [
      { author: 'alice', value: 0.5 },
      { author: 'bob', value: 1.2 },
      { author: 'charlie', value: 3.5 },
      { author: 'dave', value: 0.8 },
    ],
    openTime: [
      { period: '2025-01', value: 2.1, method: 'average' },
      { period: '2025-02', value: 2.3, method: 'average' },
      { period: '2025-03', value: 2.8, method: 'average' },
      { period: '2025-04', value: 4.5, method: 'average' },
    ],
    byAuthor: [
      { author: 'alice', count: 12 },
      { author: 'bob', count: 15 },
      { author: 'charlie', count: 8 },
    ],
    commentsByAuthor: [
      { author: 'reviewer-a', count: 45 },
      { author: 'reviewer-b', count: 20 },
      { author: 'reviewer-c', count: 15 },
    ],
    firstCommentTime: [
      { author: 'alice', value: 3, method: 'average', change_requests_with_comments: 10 },
      { author: 'charlie', value: 28, method: 'average', change_requests_with_comments: 7 },
    ],
    throughput: [
      { period: '2025-01', opened: 12, closed: 10 },
      { period: '2025-02', opened: 14, closed: 12 },
    ],
  };

  withDescriptionQuality(descriptionQuality: ChangeRequestDescriptionQuality): this {
    this.data.descriptionQuality = descriptionQuality;
    return this;
  }

  withReviewTime(reviewTime: ChangeRequestDashboardData['reviewTime']): this {
    this.data.reviewTime = reviewTime;
    return this;
  }

  withOpenTime(openTime: ChangeRequestOpenTimeItem[]): this {
    this.data.openTime = openTime;
    return this;
  }

  withCommentsByAuthor(commentsByAuthor: CommentAuthor[]): this {
    this.data.commentsByAuthor = commentsByAuthor;
    return this;
  }

  withFirstCommentTime(firstCommentTime: FirstCommentMetric[]): this {
    this.data.firstCommentTime = firstCommentTime;
    return this;
  }

  withThroughput(throughput: ChangeRequestDashboardData['throughput']): this {
    this.data.throughput = throughput;
    return this;
  }

  withSummary(summary: ChangeRequestSummary): this {
    this.data.summary = summary;
    return this;
  }

  withEmpty(): this {
    this.data = {
      summary: null,
      reviewTime: [],
      openTime: [],
      byAuthor: [],
      commentsByAuthor: [],
      firstCommentTime: [],
      throughput: [],
    };
    return this;
  }

  build(): ChangeRequestDashboardData {
    return structuredClone(this.data);
  }
}
