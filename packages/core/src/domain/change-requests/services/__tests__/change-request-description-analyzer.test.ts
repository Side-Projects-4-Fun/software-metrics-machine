import { describe, expect, it } from 'vitest';
import { ChangeRequestDescriptionAnalyzer } from '../change-request-description-analyzer';
import type { ChangeRequestDescriptionAssessment } from '../../change-request-description-types';
import { ChangeRequestBuilder } from '../../../../test/domain/domain-builders';

const analyzer = new ChangeRequestDescriptionAnalyzer();

const detailedDescription = [
  '## Summary',
  'Adds change request description quality analysis so reviewers can see how much context each pull request provides before reading the diff.',
  '',
  '## Why',
  'Thin descriptions force reviewers to reverse engineer intent from the code and slow the whole review down.',
  '',
  '## Changes',
  '- Adds a deterministic analyzer',
  '- Adds an aggregate quality service',
  '',
  '## How to test',
  'Run pnpm test and inspect the description quality output for the sample project.',
  '',
  'Fixes #123',
  '',
  '[Design doc](https://example.com/design)',
  '',
  '```ts',
  'const score = analyzer.analyze(changeRequest).score;',
  '```',
  '',
  '![Dashboard](https://example.com/dashboard.png)',
].join('\n');

function assessDescription(description: string): ChangeRequestDescriptionAssessment {
  return analyzer.analyze(new ChangeRequestBuilder().withDescription(description).build());
}

describe('ChangeRequestDescriptionAnalyzer', () => {
  it('scores a comprehensive description as excellent', () => {
    const assessment = assessDescription(detailedDescription);

    expect(assessment.score).toBe(100);
    expect(assessment.grade).toBe('excellent');
    expect(assessment.missingSignals).toEqual([]);
    expect(assessment.wordCount).toBeGreaterThanOrEqual(40);
  });

  it('scores a one-word description as poor and reports missing signals', () => {
    const assessment = assessDescription('fix');

    expect(assessment.score).toBe(5.63);
    expect(assessment.grade).toBe('poor');
    expect(assessment.missingSignals).toEqual([
      'length',
      'sections',
      'lists',
      'testing',
      'issue_reference',
      'links',
      'code_or_screenshots',
    ]);
  });

  it('grades an empty description as missing with every signal absent', () => {
    const assessment = assessDescription('');

    expect(assessment.score).toBe(0);
    expect(assessment.grade).toBe('missing');
    expect(assessment.wordCount).toBe(0);
    expect(assessment.missingSignals).toEqual([
      'description',
      'length',
      'sections',
      'lists',
      'testing',
      'issue_reference',
      'links',
      'code_or_screenshots',
    ]);
  });

  it('treats a placeholder body as a missing description', () => {
    const assessment = assessDescription('N/A');

    expect(assessment.score).toBe(0);
    expect(assessment.grade).toBe('missing');
    expect(assessment.missingSignals).toContain('description');
  });

  it('awards partial length credit for a long unstructured description', () => {
    const assessment = assessDescription(
      'This change updates the change request domain so that reviewers can understand the intent of every pull request without opening the diff first and guessing what changed or why it changed.'
    );

    expect(assessment.score).toBe(24.38);
    expect(assessment.grade).toBe('poor');
    expect(assessment.signals[1].present).toBe(true);
    expect(assessment.signals[2].present).toBe(false);
  });

  it('awards code and screenshot credit without counting URLs as supporting links', () => {
    const assessment = assessDescription(
      ['```js', 'const score = 100;', '```', '![Before](https://example.com/before.png)'].join('\n')
    );

    expect(assessment.score).toBe(20);
    expect(assessment.signals[7].present).toBe(true);
    expect(assessment.signals[6].present).toBe(false);
  });

  it('detects a Jira-style issue reference', () => {
    const assessment = assessDescription('Refs PROJ-42 and keeps the change scoped to one module.');

    expect(assessment.signals[5].present).toBe(true);
    expect(assessment.missingSignals).not.toContain('issue_reference');
  });
});
