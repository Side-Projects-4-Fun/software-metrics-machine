import type { DetectionReport } from '../../../detectors';
import type { Commit, Issue, IssueProvider } from '../../../domain-types';
import type { Repository } from '../../../infrastructure';
import { CommitTicketLinkageDetector } from './commit-ticket-linkage-detector';
import type { CommitTicketReference, TicketReference } from './commit-ticket-linkage-detector';

export class CommitTicketLinkageService {
  private readonly detector = new CommitTicketLinkageDetector();

  constructor(
    private readonly commitsRepository: Repository<Commit>,
    private readonly issuesRepository: Repository<Issue>,
    private readonly provider: IssueProvider
  ) {}

  async detectCommitTicketLinkage(): Promise<DetectionReport<CommitTicketReference>> {
    const commits = await this.commitsRepository.loadAll();
    const issues = await this.issuesRepository.loadAll();
    const tickets: TicketReference[] = issues.flatMap((issue) =>
      issue.key ? [{ key: issue.key, tokens: this.tokensFor(issue.key) }] : []
    );

    return this.detector.detect({ commits, tickets });
  }

  private tokensFor(key: string): string[] {
    if (this.provider === 'github' && /^\d+$/.test(key)) {
      return [`#${key}`];
    }

    return [key];
  }
}
