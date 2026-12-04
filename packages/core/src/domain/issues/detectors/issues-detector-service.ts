import type { DetectionReport } from '../../../detectors';
import type { Issue } from '../../../domain-types';
import type { IIssuesRepository, IssueFilters } from '../issues-repository';
import { BddStyleDetector } from './bdd-style-detector';

export class IssuesDetectorService {
  constructor(
    private readonly issuesRepository: IIssuesRepository,
    private readonly bddStyleDetector: BddStyleDetector = new BddStyleDetector()
  ) {}

  async detectBddStyle(filters: IssueFilters = {}): Promise<DetectionReport<Issue>> {
    const issues = await this.issuesRepository.getIssues(filters);
    return this.bddStyleDetector.detect(issues);
  }
}
