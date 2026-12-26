import type { DetectionReport } from '../../../detectors';
import type { Issue } from '../../../domain-types';
import type { IssuesRepository, IssueFilters } from '../issues-repository';
import { BddStyleDetector } from './bdd-style-detector';
import { IssueAuthorProportionDetector } from './issue-author-proportion-detector';
import { IssueBugRatioDetector } from './issue-bug-ratio-detector';
import { IssueScopeUpdatesDetector } from './issue-scope-updates-detector';
import { IssueSpikeProportionDetector } from './issue-spike-proportion-detector';
import type { IssueAuthorProportion } from './issue-author-proportion-detector';

export class IssuesDetectorService {
  private readonly bddStyleDetector = new BddStyleDetector();
  private readonly authorProportionDetector = new IssueAuthorProportionDetector();
  private readonly bugRatioDetector = new IssueBugRatioDetector();
  private readonly scopeUpdatesDetector = new IssueScopeUpdatesDetector();
  private readonly spikeProportionDetector = new IssueSpikeProportionDetector();

  constructor(private readonly issuesRepository: IssuesRepository) {}

  async detectBddStyle(filters: IssueFilters = {}): Promise<DetectionReport<Issue>> {
    const issues = await this.issuesRepository.getIssues(filters);
    return this.bddStyleDetector.detect(issues);
  }

  async detectAuthorProportion(
    filters: IssueFilters = {}
  ): Promise<DetectionReport<IssueAuthorProportion>> {
    const issues = await this.issuesRepository.getIssues(filters);
    return this.authorProportionDetector.detect(issues);
  }

  async detectBugRatio(filters: IssueFilters = {}): Promise<DetectionReport<Issue>> {
    const issues = await this.issuesRepository.getIssues(filters);
    return this.bugRatioDetector.detect(issues);
  }

  async detectScopeUpdates(filters: IssueFilters = {}): Promise<DetectionReport<Issue>> {
    const issues = await this.issuesRepository.getIssues(filters);
    return this.scopeUpdatesDetector.detect(issues);
  }

  async detectSpikeProportion(filters: IssueFilters = {}): Promise<DetectionReport<Issue>> {
    const issues = await this.issuesRepository.getIssues(filters);
    return this.spikeProportionDetector.detect(issues);
  }
}
