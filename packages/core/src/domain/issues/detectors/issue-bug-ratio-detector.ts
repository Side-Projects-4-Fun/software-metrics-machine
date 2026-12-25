import type { Issue } from '../../../domain-types';
import {
  buildDetectionReport,
  matchPatterns,
  type DetectionEvidence,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
  type PatternDefinition,
} from '../../../detectors';

const BUG_TITLE_PATTERN: PatternDefinition = {
  id: 'bug',
  label: 'Bug',
  pattern: /\bbugs?\b/i,
};

const BUG_LABEL = 'bug';

function hasBugLabel(issue: Issue): boolean {
  return (issue.labels ?? []).some((label) => label.trim().toLowerCase() === BUG_LABEL);
}

export class IssueBugRatioDetector implements Detector<Issue> {
  readonly id = 'issue-bug-ratio';
  readonly namespace = 'issue' as const;
  readonly description = 'Proportion of tickets classified as bugs by title or label.';

  detect(issues: Issue[]): DetectionReport<Issue> {
    const matched: Array<DetectionMatch<Issue>> = [];
    const unmatched: Issue[] = [];

    for (const issue of issues) {
      const title = issue.title ?? '';
      const titleMatches = matchPatterns(title, [BUG_TITLE_PATTERN]);
      const titleMatch = titleMatches.length > 0;
      const labelMatch = hasBugLabel(issue);

      if (!titleMatch && !labelMatch) {
        unmatched.push(issue);
        continue;
      }

      matched.push({
        item: issue,
        evidence: this.buildEvidence(issue, titleMatch, labelMatch, titleMatches[0]?.label),
      });
    }

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: issues.length,
      matched,
      unmatched,
      summary: {
        bugTickets: matched.length,
        nonBugTickets: unmatched.length,
        totalTickets: issues.length,
      },
    });
  }

  private buildEvidence(
    issue: Issue,
    titleMatch: boolean,
    labelMatch: boolean,
    patternLabel?: string
  ): DetectionEvidence {
    const reasons: string[] = [];

    if (titleMatch) {
      reasons.push('title mentions "bug"');
    }

    if (labelMatch) {
      reasons.push('label "bug" is present');
    }

    const matchedBy: string[] = [];

    if (titleMatch) {
      matchedBy.push('title');
    }

    if (labelMatch) {
      matchedBy.push('label');
    }

    const evidence: DetectionEvidence = {
      description: `Issue ${issue.key ?? issue.id} is a bug: ${reasons.join(' and ')}.`,
      details: {
        title: issue.title ?? '',
        labels: issue.labels ?? [],
        matchedBy,
      },
    };

    if (titleMatch) {
      evidence.patternId = BUG_TITLE_PATTERN.id;
      evidence.captures = { bug: patternLabel ?? BUG_TITLE_PATTERN.label };
    }

    return evidence;
  }
}
