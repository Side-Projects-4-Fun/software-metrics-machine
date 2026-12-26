import type { ChangeRequestEvaluationService } from '../change-requests/services/change-request-evaluation-service';
import type { ChangeRequestsDetectorService } from '../change-requests/detectors/change-requests-detector-service';
import type { ChangeRequestsService } from '../change-requests/services/change-requests-service';
import type { ArchitectureEvaluationService } from '../architecture/architecture-evaluation-service';
import type { ArchitectureService } from '../architecture/architecture-service';
import type { BigOService } from '../code/big-o/big-o-service';
import type { CodeEvaluationService } from '../code/code-evaluation-service';
import type { TestSmellsService } from '../code/detectors/test-smells-service';
import type { CommitTicketLinkageService } from '../issues/detectors/commit-ticket-linkage-service';
import type { CodemaatService } from '../code/codemaat/codemaat-service';
import type { CodeMetricsRepository } from '../code/codemaat/repositories/codemaat-metrics-repository';
import type { OneToOneTestFilesService } from '../code/detectors/one-to-one-test-files-service';
import type { PairingService } from '../code/pairing/pairing-service';
import type { SonarqubeEvaluationService } from '../code/sonarqube/sonarqube-evaluation-service';
import type { IssuesRepository } from '../issues/issues-repository';
import type { IssuesDetectorService } from '../issues/detectors/issues-detector-service';
import type { PipelineEvaluationService } from '../pipelines/services/pipeline-evaluation-service';
import type { PipelinesDetectorService } from '../pipelines/detectors/pipelines-detector-service';
import type { PipelineImplementation } from '../pipelines/services/pipeline-implementation';
import type { PipelinesService } from '../pipelines/service';
import type { SonarqubeRepository } from '../../providers/sonarqube/repositories/sonarqube-repository';
import type {
  ComponentsMetric,
  CouplingMetric,
  OwnershipMetric,
} from '../../engineering-health/adapters/architecture';
import type {
  KnowledgeDistributionMetric,
  PairProgrammingMetric,
  ReviewParticipationMetric,
  ReviewTimeMetric,
} from '../../engineering-health/adapters/collaboration';
import type {
  DeploymentFrequencyMetric,
  FailureRateMetric,
  LeadTimeMetric,
  PipelineDurationMetric,
} from '../../engineering-health/adapters/delivery';
import type {
  ComplexityMetric,
  CoverageMetric,
  DuplicationMetric,
} from '../../engineering-health/adapters/quality';
import type { CatalogMetricId } from './metric-catalog';

export interface MetricServiceRegistry {
  ChangeRequestsService: ChangeRequestsService;
  ChangeRequestsDetectorService: ChangeRequestsDetectorService;
  ChangeRequestEvaluationService: ChangeRequestEvaluationService;
  PipelineImplementation: PipelineImplementation;
  PipelinesService: PipelinesService;
  PipelinesDetectorService: PipelinesDetectorService;
  PipelineEvaluationService: PipelineEvaluationService;
  CodemaatService: CodemaatService;
  CodeMaatMetricsRepository: CodeMetricsRepository;
  PairingService: PairingService;
  BigOService: BigOService;
  CodeEvaluationService: CodeEvaluationService;
  TestSmellsService: TestSmellsService;
  OneToOneTestFilesService: OneToOneTestFilesService;
  CommitTicketLinkageService: CommitTicketLinkageService;
  SonarqubeRepository: SonarqubeRepository;
  SonarqubeEvaluationService: SonarqubeEvaluationService;
  ArchitectureService: ArchitectureService;
  ArchitectureEvaluationService: ArchitectureEvaluationService;
  IssuesRepository: IssuesRepository;
  IssuesDetectorService: IssuesDetectorService;
  DeploymentFrequencyMetric: DeploymentFrequencyMetric;
  LeadTimeMetric: LeadTimeMetric;
  PipelineDurationMetric: PipelineDurationMetric;
  FailureRateMetric: FailureRateMetric;
  ComplexityMetric: ComplexityMetric;
  DuplicationMetric: DuplicationMetric;
  CoverageMetric: CoverageMetric;
  ReviewTimeMetric: ReviewTimeMetric;
  ReviewParticipationMetric: ReviewParticipationMetric;
  PairProgrammingMetric: PairProgrammingMetric;
  KnowledgeDistributionMetric: KnowledgeDistributionMetric;
  CouplingMetric: CouplingMetric;
  OwnershipMetric: OwnershipMetric;
  ComponentsMetric: ComponentsMetric;
}

export type MetricMethodReference = {
  [Service in keyof MetricServiceRegistry]: {
    readonly service: Service;
    readonly method: keyof MetricServiceRegistry[Service];
  };
}[keyof MetricServiceRegistry];

export const METRIC_IMPLEMENTATIONS = {
  'cr-summary': { service: 'ChangeRequestsService', method: 'getSummary' },
  'cr-metrics': { service: 'ChangeRequestsService', method: 'getMetrics' },
  'cr-throughput': { service: 'ChangeRequestsService', method: 'getThroughTime' },
  'cr-volume-by-author': { service: 'ChangeRequestsService', method: 'getByAuthor' },
  'cr-review-time': { service: 'ChangeRequestsService', method: 'getReviewTime' },
  'cr-open-time': { service: 'ChangeRequestsService', method: 'getOpenTimeBy' },
  'cr-comments-per-cr': { service: 'ChangeRequestsService', method: 'getMetrics' },
  'cr-comments-by-author': { service: 'ChangeRequestsService', method: 'getCommentsByAuthor' },
  'cr-first-comment-time': { service: 'ChangeRequestsService', method: 'getFirstCommentTime' },
  'cr-description-quality': { service: 'ChangeRequestsService', method: 'getDescriptionQuality' },
  'cr-metrics-by-week': { service: 'ChangeRequestsService', method: 'getMetricsByWeek' },
  'cr-metrics-by-month': { service: 'ChangeRequestsService', method: 'getMetricsByMonth' },
  'cr-label-summary': { service: 'ChangeRequestsService', method: 'getLabelSummaries' },
  'cr-test-file-review-comments': {
    service: 'ChangeRequestsDetectorService',
    method: 'detectTestFileReviewComments',
  },
  'cr-evaluation': { service: 'ChangeRequestEvaluationService', method: 'evaluate' },

  'pl-summary': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-status-counts': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-job-status-counts': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-run-duration': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-runs-over-time': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-jobs-summary': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-job-duration': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-job-duration-by-day': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-job-steps-duration': { service: 'PipelinesService', method: 'getJobStepsTime' },
  'pl-job-steps-duration-by-day': { service: 'PipelinesService', method: 'getJobStepsTimeByDay' },
  'pl-reruns-by-day': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-jobs-duration-by-workflow': { service: 'PipelineImplementation', method: 'dashboard' },
  'pl-deployment-frequency': {
    service: 'PipelinesService',
    method: 'getDeploymentFrequencyWithAllIntervals',
  },
  'pl-lead-time': { service: 'PipelineImplementation', method: 'getLeadTime' },
  'pl-evaluation': { service: 'PipelineEvaluationService', method: 'evaluate' },
  'pl-flaky-tests': { service: 'PipelinesDetectorService', method: 'detectFlakyTests' },
  'pl-integration-test-executions': {
    service: 'PipelinesDetectorService',
    method: 'detectIntegrationTestExecutions',
  },
  'pl-test-failure-rate': {
    service: 'PipelinesDetectorService',
    method: 'detectTestFailureRate',
  },
  'pl-test-suite-duration': {
    service: 'PipelinesDetectorService',
    method: 'detectTestSuiteDuration',
  },
  'pl-test-suite-continuity': {
    service: 'PipelinesDetectorService',
    method: 'detectTestSuiteContinuity',
  },

  'code-big-o': { service: 'BigOService', method: 'listFiles' },
  'code-summary': { service: 'PairingService', method: 'getPairingIndex' },
  'code-churn': { service: 'CodemaatService', method: 'getCodeChurn' },
  'code-author-churn': { service: 'CodemaatService', method: 'getAuthorChurn' },
  'code-coupling': { service: 'CodemaatService', method: 'getFileCoupling' },
  'code-layered-coupling': { service: 'CodeMaatMetricsRepository', method: 'getLayeredCoupling' },
  'code-entity-churn': { service: 'CodeMaatMetricsRepository', method: 'getEntityChurn' },
  'code-entity-effort': { service: 'CodemaatService', method: 'getEntityEffort' },
  'code-entity-ownership': { service: 'CodemaatService', method: 'getEntityOwnership' },
  'code-pairing-index': { service: 'PairingService', method: 'getPairingIndex' },
  'code-crap': { service: 'CodeEvaluationService', method: 'listCrapMetrics' },
  'code-churn-history': { service: 'CodeMaatMetricsRepository', method: 'getCodeChurnHistory' },
  'code-coupling-history': {
    service: 'CodeMaatMetricsRepository',
    method: 'getFileCouplingHistory',
  },
  'code-layered-coupling-history': {
    service: 'CodeMaatMetricsRepository',
    method: 'getLayeredCouplingHistory',
  },
  'code-entity-churn-history': {
    service: 'CodeMaatMetricsRepository',
    method: 'getEntityChurnHistory',
  },
  'code-entity-effort-history': {
    service: 'CodeMaatMetricsRepository',
    method: 'getEntityEffortHistory',
  },
  'code-entity-ownership-history': {
    service: 'CodeMaatMetricsRepository',
    method: 'getEntityOwnershipHistory',
  },
  'code-evaluation': { service: 'CodeEvaluationService', method: 'evaluate' },
  'code-test-smells': { service: 'TestSmellsService', method: 'detectTestSmells' },
  'code-one-to-one-test-files': {
    service: 'OneToOneTestFilesService',
    method: 'detectOneToOneTestFiles',
  },
  'issue-commit-ticket-linkage': {
    service: 'CommitTicketLinkageService',
    method: 'detectCommitTicketLinkage',
  },

  'sq-coverage': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-maintainability-rating': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-reliability-rating': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-security-rating': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-complexity': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-cognitive-complexity': { service: 'SonarqubeRepository', method: 'loadComponentTree' },
  'sq-duplication-density': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-ncloc': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-code-smells': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-bugs': { service: 'SonarqubeRepository', method: 'loadAll' },
  'sq-component-tree': { service: 'SonarqubeRepository', method: 'loadComponentTree' },
  'sq-component-tree-history': {
    service: 'SonarqubeRepository',
    method: 'loadAllComponentTreeEntries',
  },
  'sq-measurements': { service: 'SonarqubeRepository', method: 'loadMeasurements' },
  'sq-measurements-history': {
    service: 'SonarqubeRepository',
    method: 'loadAllMeasurementEntries',
  },
  'sq-evaluation': { service: 'SonarqubeEvaluationService', method: 'evaluate' },

  'arch-snapshot': { service: 'ArchitectureService', method: 'listSnapshots' },
  'arch-summary': { service: 'ArchitectureService', method: 'getSnapshot' },
  'arch-view': { service: 'ArchitectureService', method: 'getView' },
  'arch-container-count': { service: 'ArchitectureEvaluationService', method: 'evaluate' },
  'arch-dependency-concentration': { service: 'ArchitectureEvaluationService', method: 'evaluate' },
  'arch-hub-dependency': { service: 'ArchitectureEvaluationService', method: 'evaluate' },
  'arch-orphan-nodes': { service: 'ArchitectureEvaluationService', method: 'evaluate' },
  'arch-confidence-health': { service: 'ArchitectureEvaluationService', method: 'evaluate' },
  'arch-evaluation': { service: 'ArchitectureEvaluationService', method: 'evaluate' },

  'issue-total': { service: 'IssuesRepository', method: 'getIssues' },
  'issue-list': { service: 'IssuesRepository', method: 'getIssues' },
  'issue-bdd-style': { service: 'IssuesDetectorService', method: 'detectBddStyle' },
  'issue-author-proportion': { service: 'IssuesDetectorService', method: 'detectAuthorProportion' },
  'issue-bug-ratio': { service: 'IssuesDetectorService', method: 'detectBugRatio' },
  'issue-scope-updates': { service: 'IssuesDetectorService', method: 'detectScopeUpdates' },
  'issue-spike-proportion': { service: 'IssuesDetectorService', method: 'detectSpikeProportion' },

  'deployment-frequency': { service: 'DeploymentFrequencyMetric', method: 'calculate' },
  'lead-time': { service: 'LeadTimeMetric', method: 'calculate' },
  'pipeline-duration': { service: 'PipelineDurationMetric', method: 'calculate' },
  'failure-rate': { service: 'FailureRateMetric', method: 'calculate' },
  complexity: { service: 'ComplexityMetric', method: 'calculate' },
  duplication: { service: 'DuplicationMetric', method: 'calculate' },
  coverage: { service: 'CoverageMetric', method: 'calculate' },
  'review-time': { service: 'ReviewTimeMetric', method: 'calculate' },
  'review-participation': { service: 'ReviewParticipationMetric', method: 'calculate' },
  'pair-programming': { service: 'PairProgrammingMetric', method: 'calculate' },
  'knowledge-distribution': { service: 'KnowledgeDistributionMetric', method: 'calculate' },
  coupling: { service: 'CouplingMetric', method: 'calculate' },
  ownership: { service: 'OwnershipMetric', method: 'calculate' },
  components: { service: 'ComponentsMetric', method: 'calculate' },
} as const satisfies Record<CatalogMetricId, MetricMethodReference>;

type Equal<Left, Right> =
  (<Type>() => Type extends Left ? 1 : 2) extends <Type>() => Type extends Right ? 1 : 2
    ? true
    : false;
type Expect<Value extends true> = Value;

export type MetricImplementationCoverage = Expect<
  Equal<keyof typeof METRIC_IMPLEMENTATIONS, CatalogMetricId>
>;
