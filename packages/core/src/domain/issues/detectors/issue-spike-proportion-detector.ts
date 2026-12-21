import type { Issue } from '../../../domain-types';
import {
  buildDetectionReport,
  matchPatterns,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
  type PatternDefinition,
} from '../../../detectors';

const SPIKE_PATTERN: PatternDefinition = {
  id: 'spike',
  label: 'Spike',
  pattern: /\bspike\b/i,
};

export class IssueSpikeProportionDetector implements Detector<Issue> {
  readonly id = 'issue-spike-proportion';
  readonly namespace = 'issue' as const;
  readonly description = 'Proportion of tickets whose title marks them as spikes.';

  detect(issues: Issue[]): DetectionReport<Issue> {
    const matched: Array<DetectionMatch<Issue>> = [];
    const unmatched: Issue[] = [];

    for (const issue of issues) {
      const title = issue.title ?? '';
      const matches = matchPatterns(title, [SPIKE_PATTERN]);

      if (matches.length > 0) {
        matched.push({
          item: issue,
          evidence: {
            description: `Issue ${issue.key ?? issue.id} title mentions "spike".`,
            patternId: SPIKE_PATTERN.id,
            captures: { spike: matches[0].label },
            details: { field: 'title', title },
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
        spikeTickets: matched.length,
        nonSpikeTickets: unmatched.length,
        totalTickets: issues.length,
      },
    });
  }
}
