import type { Issue } from '../../../domain-types';
import {
  buildDetectionReport,
  matchPatterns,
  type Detector,
  type DetectionMatch,
  type DetectionReport,
  type PatternDefinition,
} from '../../../detectors';

const BDD_CLAUSES: PatternDefinition[] = [
  { id: 'given', label: 'Given', pattern: /\bgiven\b/i },
  { id: 'when', label: 'When', pattern: /\bwhen\b/i },
  { id: 'then', label: 'Then', pattern: /\bthen\b/i },
];

export class BddStyleDetector implements Detector<Issue> {
  readonly id = 'issue-bdd-style';
  readonly namespace = 'issue' as const;
  readonly description =
    'Issues whose description follows BDD style with Given, When, and Then clauses.';

  detect(issues: Issue[]): DetectionReport<Issue> {
    const matched: Array<DetectionMatch<Issue>> = [];
    const unmatched: Issue[] = [];

    for (const issue of issues) {
      const usesDescription = Boolean(issue.description?.trim());
      const text = usesDescription ? issue.description : issue.title;
      const matches = matchPatterns(text ?? '', BDD_CLAUSES);
      const clauseIds = new Set(matches.map((match) => match.patternId));

      if (BDD_CLAUSES.every((clause) => clauseIds.has(clause.id))) {
        matched.push({
          item: issue,
          evidence: {
            description: `Issue ${issue.key ?? issue.id} contains Given, When and Then clauses.`,
            captures: Object.fromEntries(matches.map((match) => [match.patternId, match.label])),
            details: {
              field: usesDescription ? 'description' : 'title',
              clauses: matches.map((match) => match.label),
            },
          },
        });
      } else {
        unmatched.push(issue);
      }
    }

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: issues.length,
      matched,
      unmatched,
      summary: {
        bddIssues: matched.length,
        nonBddIssues: unmatched.length,
      },
    });
  }
}
