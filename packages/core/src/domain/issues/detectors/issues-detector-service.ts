import type { DetectionReport } from '../../../detectors';
import type { Issue } from '../../../domain-types';
import type { IIssuesRepository, IssueFilters } from '../issues-repository';
import { BddStyleDetector } from './bdd-style-detector';
import { IssueAuthorProportionDetector } from './issue-author-proportion-detector';
import type { IssueAuthorProportion } from './issue-author-proportion-detector';

export class IssuesDetectorService {
  private readonly bddStyleDetector = new BddStyleDetector();
  private readonly authorProportionDetector = new IssueAuthorProportionDetector();

  constructor(private readonly issuesRepository: IIssuesRepository) {}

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
}
