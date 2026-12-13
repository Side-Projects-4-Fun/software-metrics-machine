import { describe, expect, it } from 'vitest';
import { ChangeRequestDescriptionQualityService } from '../change-request-description-quality-service';
import { DefaultChangeRequestsService } from '../change-requests-service';
import type { ChangeRequestDetails } from '../../change-request-types';
import { ChangeRequestBuilder } from '../../../../test/domain/domain-builders';
import { ReadChangeRequestsRepositoryBuilder } from '../../../../test/repositories/repository-builders';
import { MockLoggerBuilder } from '../../../../test/infrastructure/mock-logger-builder';
import { TimeZoneProvider } from '../../../../infrastructure/timezone-provider';

const logger = new MockLoggerBuilder().build();

const detailedDescription = [
  '## Summary',
  'This change adds a deterministic analyzer that scores change request descriptions and gives reviewers the context they need before opening the diff.',
  '',
  '## Changes',
  '- Adds the analyzer',
  '- Adds the aggregate service',
  '',
  '## How to test',
  'Run pnpm test and verify the description quality report for the sample project.',
  '',
  'Fixes #42',
].join('\n');

function buildDetailedChangeRequest(): ChangeRequestDetails {
  return new ChangeRequestBuilder()
    .withId(1)
    .withNumber(1)
    .withAuthor('Alice')
    .withTitle('Add description quality')
    .withDescription(detailedDescription)
    .build();
}

function buildMissingChangeRequest(): ChangeRequestDetails {
  return new ChangeRequestBuilder()
    .withId(2)
    .withNumber(2)
    .withAuthor('Bob')
    .withTitle('Fix typo')
    .withDescription('')
    .build();
}

describe('ChangeRequestDescriptionQualityService', () => {
  const service = new ChangeRequestDescriptionQualityService();

  it('aggregates scores, grades, coverage and rankings', () => {
    const quality = service.assess([buildDetailedChangeRequest(), buildMissingChangeRequest()]);

    expect(quality.totalChangeRequests).toBe(2);
    expect(quality.withDescription).toBe(1);
    expect(quality.missingDescription).toBe(1);
    expect(quality.averageScore).toBe(40);
    expect(quality.medianScore).toBe(40);
    expect(quality.averageScoreWithDescription).toBe(80);
    expect(quality.gradeDistribution).toEqual({
      excellent: 1,
      good: 0,
      fair: 0,
      poor: 0,
      missing: 1,
    });
    expect(quality.signalCoverage[0].coverage).toBe(50);
    expect(quality.signalCoverage[1].coverage).toBe(50);
    expect(quality.signalCoverage[6].coverage).toBe(0);
    expect(quality.signalCoverage[7].coverage).toBe(0);
    expect(quality.lowestScoring[0].number).toBe(2);
    expect(quality.lowestScoring[0].grade).toBe('missing');
    expect(quality.highestScoring[0].number).toBe(1);
    expect(quality.highestScoring[0].score).toBe(80);
  });

  it('groups authors by average score and limits ranked lists', () => {
    const quality = service.assess(
      [
        buildDetailedChangeRequest(),
        new ChangeRequestBuilder()
          .withId(3)
          .withNumber(3)
          .withAuthor('Alice')
          .withDescription('')
          .build(),
        new ChangeRequestBuilder()
          .withId(4)
          .withNumber(4)
          .withAuthor('Bob')
          .withDescription('fix')
          .build(),
      ],
      1
    );

    expect(quality.byAuthor).toHaveLength(2);
    expect(quality.byAuthor[0].author).toBe('Bob');
    expect(quality.byAuthor[0].averageScore).toBe(5.63);
    expect(quality.byAuthor[0].lowQuality).toBe(1);
    expect(quality.byAuthor[1].author).toBe('Alice');
    expect(quality.byAuthor[1].averageScore).toBe(40);
    expect(quality.byAuthor[1].missingDescriptions).toBe(1);
    expect(quality.lowestScoring).toHaveLength(1);
    expect(quality.highestScoring).toHaveLength(1);
  });

  it('exposes description quality through the change requests service', async () => {
    const repository = new ReadChangeRequestsRepositoryBuilder()
      .withChangeRequests([buildDetailedChangeRequest(), buildMissingChangeRequest()])
      .build();
    const changeRequestsService = new DefaultChangeRequestsService(
      repository,
      new TimeZoneProvider('UTC'),
      logger
    );

    const quality = await changeRequestsService.getDescriptionQuality(undefined, 5);

    expect(quality.totalChangeRequests).toBe(2);
    expect(quality.averageScore).toBe(40);
    expect(quality.lowestScoring).toHaveLength(2);
  });
});
